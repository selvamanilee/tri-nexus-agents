'use client';

import { Loader, Paperclip } from 'lucide-react';
import { ChangeEvent, useRef, useState } from 'react';
import type { Attachment } from '../../lib/context';
import {
  ACCEPT,
  MAX_ZIP_ENTRY_BYTES,
  inSkippedDir,
  isReadablePath,
  isSecretEnvFile,
  redactEnv,
} from '../../lib/file-types';

export { ACCEPT };

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // per file; matches app/api/extract

/**
 * Repacks a .zip with only the files the server would read, dropping node_modules, build output,
 * virtualenvs, binaries and lock files. A 600 MB project zip is usually a few MB of source.
 */
async function slimZip(file: File) {
  const { default: JSZip } = await import('jszip');
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error(`${file.name}: not a valid zip file.`);
  }
  const slim = new JSZip();
  let kept = 0;
  for (const entry of Object.values(zip.files)) {
    const path = entry.name.replace(/\\/g, '/');
    if (entry.dir || inSkippedDir(path) || !isReadablePath(path)) continue;
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    if (size > MAX_ZIP_ENTRY_BYTES) continue;
    // Env files keep their variable names but lose their values before anything is uploaded.
    if (isSecretEnvFile(path)) slim.file(path, redactEnv(await entry.async('string')));
    else slim.file(path, await entry.async('uint8array'));
    kept++;
  }
  if (!kept) throw new Error(`${file.name}: no source code or readable documents found.`);
  const blob = await slim.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `${file.name}: still ${Math.round(blob.size / 1048576)} MB of source after removing dependencies and ` +
        'build output (limit 15 MB). Zip a smaller part of the codebase.'
    );
  }
  return new File([blob], file.name, { type: 'application/zip' });
}

/** Sends files to the server for text extraction; returns the readable ones and the failures. */
export async function extractFiles(files: File[]) {
  const form = new FormData();
  const failed: string[] = [];
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      try {
        form.append('files', await slimZip(file));
      } catch (err) {
        failed.push(err instanceof Error ? err.message : `${file.name}: could not read the zip.`);
      }
    } else if (file.size > MAX_UPLOAD_BYTES) {
      failed.push(`${file.name}: larger than 15 MB.`);
    } else {
      form.append('files', file);
    }
  }
  if (!form.has('files')) return { added: [] as Attachment[], failed };

  const response = await fetch('/api/extract', { method: 'POST', body: form });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Upload failed.');

  const added: Attachment[] = [];
  for (const file of data.files as { name: string; text?: string; error?: string }[]) {
    if (file.text) added.push({ name: file.name, text: file.text });
    else failed.push(`${file.name}: ${file.error}`);
  }
  return { added, failed };
}

type Props = {
  attachments: Attachment[];
  onChange: (next: Attachment[]) => void;
  label?: string;
  disabled?: boolean;
};

export default function Attachments({ attachments, onChange, label = 'Attach documents', disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;

    setUploading(true);
    setError('');
    try {
      const { added, failed } = await extractFiles(files);
      const kept = attachments.filter((a) => !added.some((n) => n.name === a.name));
      onChange([...kept, ...added]);
      if (failed.length) setError(failed.join(' · '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="attachments">
      <div className="attachRow">
        <button
          type="button"
          className="ghost attachBtn"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || uploading}
        >
          {uploading ? <Loader size={16} className="spin" aria-hidden /> : <Paperclip size={16} aria-hidden />}
          {uploading ? 'Reading files…' : label}
        </button>
        <span className="hint">PDF, Word, Excel, ZIP (codebase), source code, text, Markdown, CSV</span>
        <input ref={inputRef} type="file" multiple accept={ACCEPT} hidden onChange={upload} />
      </div>
      {attachments.length > 0 && (
        <ul className="chips">
          {attachments.map((a) => (
            <li key={a.name} className="chip" title={`${a.text.length.toLocaleString()} characters extracted`}>
              <span>{a.name}</span>
              <button
                type="button"
                aria-label={`Remove ${a.name}`}
                onClick={() => onChange(attachments.filter((x) => x.name !== a.name))}
                disabled={disabled}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <div className="error small">{error}</div>}
    </div>
  );
}
