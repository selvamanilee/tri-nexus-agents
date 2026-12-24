import { toDocx, toPptx, toXlsx, type ExportSection } from '../../../lib/exporters';

export const runtime = 'nodejs';

const FORMATS = {
  docx: {
    build: toDocx,
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  xlsx: {
    build: toXlsx,
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  pptx: {
    build: toPptx,
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
} as const;

function fileName(title: string, ext: string) {
  const base = title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 80) || 'deliverables';
  return `${base}.${ext}`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const format = FORMATS[body?.format as keyof typeof FORMATS];
    const title = typeof body?.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 150) : 'Project Deliverables';
    const sections: ExportSection[] = Array.isArray(body?.sections)
      ? body.sections
          .filter((s: ExportSection) => typeof s?.title === 'string' && typeof s?.markdown === 'string')
          .map((s: ExportSection) => ({
            title: s.title.slice(0, 200),
            subtitle: typeof s.subtitle === 'string' ? s.subtitle.slice(0, 200) : undefined,
            markdown: s.markdown,
          }))
      : [];

    if (!format) {
      return Response.json({ error: 'Format must be docx, xlsx or pptx.' }, { status: 400 });
    }
    if (!sections.length) {
      return Response.json({ error: 'Nothing to export yet.' }, { status: 400 });
    }

    const buffer = await format.build({ title, sections });
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': format.type,
        'Content-Disposition': `attachment; filename="${fileName(title, body.format)}"`,
      },
    });
  } catch (error) {
    console.error('Export error:', error);
    return Response.json({ error: 'Could not build the file.' }, { status: 500 });
  }
}
