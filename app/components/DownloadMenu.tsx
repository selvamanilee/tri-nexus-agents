'use client';

import { FileSpreadsheet, FileText, Loader, Presentation, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { ExportSection } from '../../lib/exporters';

type Format = 'docx' | 'xlsx' | 'pptx';

const FORMATS: Record<Format, { label: string; Icon: LucideIcon }> = {
  docx: { label: 'Word', Icon: FileText },
  xlsx: { label: 'Excel', Icon: FileSpreadsheet },
  pptx: { label: 'PowerPoint', Icon: Presentation },
};

async function download(format: Format, title: string, sections: ExportSection[]) {
  const response = await fetch('/api/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ format, title, sections }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Download failed.');
  }
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `deliverables.${format}`;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Props = {
  title: string;
  sections: ExportSection[];
  label?: string;
  formats?: Format[];
  className?: string;
};

export default function DownloadMenu({ title, sections, label, formats = ['docx', 'xlsx', 'pptx'], className = '' }: Props) {
  const [busy, setBusy] = useState<Format | null>(null);
  const [error, setError] = useState('');

  async function run(format: Format) {
    setBusy(format);
    setError('');
    try {
      await download(format, title, sections);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={`downloads ${className}`}>
      {label && <span className="downloadLabel">{label}</span>}
      {formats.map((format) => {
        const { label: name, Icon } = FORMATS[format];
        return (
          <button
            key={format}
            type="button"
            className={`fileBtn ${format}`}
            disabled={!sections.length || busy !== null}
            onClick={() => run(format)}
            title={sections.length ? `Download as ${name}` : 'Nothing to download yet'}
          >
            {busy === format ? <Loader size={15} className="spin" aria-hidden /> : <Icon size={15} aria-hidden />}
            {name}
            <span className="ext">(.{format})</span>
          </button>
        );
      })}
      {error && <span className="error small">{error}</span>}
    </div>
  );
}
