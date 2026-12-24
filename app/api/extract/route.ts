import ExcelJS from 'exceljs';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { zipToText } from '../../../lib/archive';
import { CODE_EXTENSIONS, DOC_EXTENSIONS, TEXT_EXTENSIONS, isSecretEnvFile, redactEnv } from '../../../lib/file-types';

export const runtime = 'nodejs';

const MAX_FILE_BYTES = 15 * 1024 * 1024;
/** Must match experimental.proxyClientMaxBodySize in next.config.ts; larger bodies arrive cut short. */
const MAX_REQUEST_BYTES = 50 * 1024 * 1024;

async function spreadsheetToText(buffer: ArrayBuffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const parts: string[] = [];
  workbook.eachSheet((sheet) => {
    const rows: string[] = [];
    sheet.eachRow((row) => {
      const values = (row.values as unknown[]).slice(1).map((v) => {
        if (v == null) return '';
        if (typeof v === 'object' && 'text' in v) return String(v.text);
        if (typeof v === 'object' && 'result' in v) return String(v.result);
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        return String(v);
      });
      rows.push(values.join('\t'));
    });
    parts.push(`## Sheet: ${sheet.name}\n${rows.join('\n')}`);
  });
  return parts.join('\n\n');
}

/** PDF, Word and Excel to text; used for uploads and for documents inside a .zip. */
async function docToText(ext: string, buffer: ArrayBuffer) {
  if (ext === 'pdf') {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    return text;
  }
  if (ext === 'docx') {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
    return value;
  }
  return spreadsheetToText(buffer);
}

async function fileToText(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const buffer = await file.arrayBuffer();

  if (DOC_EXTENSIONS.includes(ext)) {
    return docToText(ext, buffer);
  }
  if (ext === 'zip') {
    return zipToText(file.name, buffer, (name, data) => docToText(name.split('.').pop()?.toLowerCase() ?? '', data));
  }
  if (TEXT_EXTENSIONS.includes(ext) || CODE_EXTENSIONS.includes(ext) || file.type.startsWith('text/')) {
    const text = new TextDecoder().decode(buffer);
    return isSecretEnvFile(file.name) ? redactEnv(text) : text;
  }
  throw new Error('Unsupported file type. Use PDF, DOCX, XLSX, ZIP, source code, TXT, MD, CSV or JSON.');
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    const size = Number(request.headers.get('content-length') ?? 0);
    const error =
      size > MAX_REQUEST_BYTES
        ? `The upload is ${Math.round(size / 1048576)} MB; the limit is ${MAX_REQUEST_BYTES / 1048576} MB per upload. ` +
          'Zip only the source folders, or attach fewer files at once.'
        : 'Expected a file upload.';
    return Response.json({ error }, { status: size > MAX_REQUEST_BYTES ? 413 : 400 });
  }

  const files = form.getAll('files').filter((f): f is File => f instanceof File);
  if (!files.length) {
    return Response.json({ error: 'No files uploaded.' }, { status: 400 });
  }

  const results = await Promise.all(
    files.map(async (file) => {
      if (file.size > MAX_FILE_BYTES) {
        return { name: file.name, error: 'File is larger than 15 MB.' };
      }
      try {
        const text = (await fileToText(file)).replace(/\u0000/g, '').trim();
        if (!text) return { name: file.name, error: 'No readable text found.' };
        return { name: file.name, text };
      } catch (error) {
        console.error(`Extract error for ${file.name}:`, error);
        return {
          name: file.name,
          error: error instanceof Error ? error.message : 'Could not read file.',
        };
      }
    })
  );

  return Response.json({ files: results });
}
