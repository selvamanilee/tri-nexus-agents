import JSZip from 'jszip';
import {
  DOC_EXTENSIONS,
  MAX_ZIP_ENTRY_BYTES,
  extOf,
  inSkippedDir,
  isReadablePath,
  isSecretEnvFile,
  readPriority,
  redactEnv,
} from './file-types';

/**
 * Turns an uploaded .zip (usually a codebase) into one text document an agent can review:
 * a file tree followed by each readable file, labelled with its path.
 */

const MAX_ENTRIES = 20_000;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024; // across the archive, uncompressed
const MAX_FILE_CHARS = 20_000;
/** About 100k tokens: room for a mid-sized codebase while leaving the model plenty of context. Matches lib/context.ts. */
const MAX_ARCHIVE_CHARS = 400_000;
const MAX_TREE_LINES = 1_000;

type DocConverter = (name: string, buffer: ArrayBuffer) => Promise<string>;

/** Uncompressed size as declared by the archive; used to refuse oversized entries before inflating them. */
function declaredSize(entry: JSZip.JSZipObject) {
  const data = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
  return data?.uncompressedSize ?? 0;
}

function looksBinary(text: string) {
  const sample = text.slice(0, 2000);
  return sample.includes('\u0000') || (sample.match(/�/g)?.length ?? 0) > 20;
}

/** The folder a file belongs to for fair sharing, e.g. "qa/apps/web" in a monorepo, or "src" in a single app. */
function unitOf(path: string) {
  const dirs = path.split('/').slice(0, -1);
  const apps = dirs.findIndex((d) => /^(apps|packages|services|modules|projects|libs)$/i.test(d));
  return apps >= 0 && dirs[apps + 1] ? dirs.slice(0, apps + 2).join('/') : dirs.slice(0, 2).join('/');
}

/**
 * Most important files first (see readPriority). Within a priority level, takes files from each app or
 * top-level folder in turn, so one large app cannot use up the whole budget before the others are seen.
 */
function fairOrder(entries: JSZip.JSZipObject[]) {
  const tiers = new Map<number, Map<string, JSZip.JSZipObject[]>>();
  for (const entry of [...entries].sort((a, b) => a.name.localeCompare(b.name))) {
    const tier = readPriority(entry.name);
    const units = tiers.get(tier) ?? new Map<string, JSZip.JSZipObject[]>();
    tiers.set(tier, units);
    const unit = unitOf(entry.name);
    units.set(unit, [...(units.get(unit) ?? []), entry]);
  }
  const ordered: JSZip.JSZipObject[] = [];
  for (const tier of [...tiers.keys()].sort((a, b) => a - b)) {
    const queues = [...tiers.get(tier)!.values()];
    while (queues.some((q) => q.length)) {
      for (const queue of queues) {
        const next = queue.shift();
        if (next) ordered.push(next);
      }
    }
  }
  return ordered;
}

export async function zipToText(archiveName: string, buffer: ArrayBuffer, convertDoc: DocConverter) {
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files).filter((e) => !e.dir);
  if (entries.length > MAX_ENTRIES) {
    throw new Error(
      `Archive has ${entries.length.toLocaleString()} files; the limit is ${MAX_ENTRIES.toLocaleString()}. ` +
        'Zip only the source folders.'
    );
  }

  const tree: string[] = [];
  const candidates: JSZip.JSZipObject[] = [];
  let skipped = 0;
  for (const entry of entries) {
    const path = entry.name.replace(/\\/g, '/');
    if (inSkippedDir(path)) {
      skipped++;
      continue;
    }
    tree.push(path);
    if (isReadablePath(path)) candidates.push(entry);
    else skipped++;
  }
  if (!candidates.length) throw new Error('No source code or readable documents found in the archive.');

  const ordered = fairOrder(candidates);

  const sections: string[] = [];
  const notIncluded: string[] = [];
  let chars = 0;
  let bytes = 0;
  for (const entry of ordered) {
    const path = entry.name.replace(/\\/g, '/');
    const size = declaredSize(entry);
    if (size > MAX_ZIP_ENTRY_BYTES) {
      notIncluded.push(`${path} (larger than 1 MB)`);
      continue;
    }
    if (chars >= MAX_ARCHIVE_CHARS || bytes + size > MAX_TOTAL_BYTES) {
      notIncluded.push(`${path} (size budget reached)`);
      continue;
    }

    let text: string;
    try {
      if (DOC_EXTENSIONS.includes(extOf(path))) {
        text = await convertDoc(path, await entry.async('arraybuffer'));
      } else {
        text = await entry.async('string');
        if (looksBinary(text)) {
          skipped++;
          continue;
        }
        if (isSecretEnvFile(path)) text = redactEnv(text);
      }
    } catch {
      notIncluded.push(`${path} (could not be read)`);
      continue;
    }
    bytes += size;
    text = text.replace(/\u0000/g, '').trim();
    if (!text) continue;

    const room = Math.min(MAX_FILE_CHARS, MAX_ARCHIVE_CHARS - chars);
    if (text.length > room) text = `${text.slice(0, room)}\n…[file truncated]`;
    const section = `### File: ${path}\n\`\`\`${extOf(path)}\n${text}\n\`\`\``;
    sections.push(section);
    chars += section.length;
  }

  const header = [
    `Archive: ${archiveName}`,
    `Files in archive: ${entries.length}. Included below: ${sections.length}. ` +
      `Skipped (dependencies, build output, binaries, lock files): ${skipped}.`,
  ];
  if (notIncluded.length) {
    header.push(
      `Not included (${notIncluded.length}): ${notIncluded.slice(0, 50).join('; ')}` +
        (notIncluded.length > 50 ? '; …' : '')
    );
  }

  tree.sort();
  return [
    header.join('\n'),
    `## File tree\n${tree.slice(0, MAX_TREE_LINES).join('\n')}${tree.length > MAX_TREE_LINES ? '\n…' : ''}`,
    `## Files\n${sections.join('\n\n')}`,
  ].join('\n\n');
}
