import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';
import PptxGenJS from 'pptxgenjs';
import { parseMarkdown, plain, withoutLeadingTitle, type Block, type Run } from './markdown-blocks';

export type ExportSection = { title: string; subtitle?: string; markdown: string };
export type ExportInput = { title: string; sections: ExportSection[] };

const BRAND = '1F3864';
const ACCENT = 'DDE5F4';

/* ---------------------------------- DOCX ---------------------------------- */

function textRuns(runs: Run[], size?: number, color?: string) {
  const out: TextRun[] = [];
  for (const run of runs) {
    run.text.split('\n').forEach((line, i) => {
      out.push(
        new TextRun({ text: line, bold: run.bold, italics: run.italic, size, color, break: i > 0 ? 1 : undefined })
      );
    });
  }
  return out;
}

function docxTable(header: string[], rows: string[][]) {
  const toRow = (cells: string[], isHeader: boolean) =>
    new TableRow({
      tableHeader: isHeader,
      children: cells.map(
        (cell) =>
          new TableCell({
            shading: isHeader ? { type: ShadingType.CLEAR, fill: BRAND, color: 'auto' } : undefined,
            margins: { top: 60, bottom: 60, left: 80, right: 80 },
            children: [
              new Paragraph({
                children: textRuns([{ text: cell, bold: isHeader }], 17, isHeader ? 'FFFFFF' : undefined),
              }),
            ],
          })
      ),
    });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [toRow(header, true), ...rows.map((r) => toRow(r, false))],
  });
}

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4];

function docxBlocks(blocks: Block[]) {
  const out: (Paragraph | Table)[] = [];
  for (const block of blocks) {
    if (block.type === 'heading') {
      out.push(new Paragraph({ text: block.text, heading: HEADINGS[Math.min(block.depth, 4) - 1] }));
    } else if (block.type === 'paragraph') {
      out.push(new Paragraph({ children: textRuns(block.runs), spacing: { after: 120 } }));
    } else if (block.type === 'list') {
      for (const item of block.items) {
        out.push(
          new Paragraph({
            children: [new TextRun({ text: `${item.marker}\t` }), ...textRuns(item.runs)],
            indent: { left: 360 + item.level * 360, hanging: 360 },
            spacing: { after: 60 },
          })
        );
      }
    } else if (block.type === 'table') {
      out.push(docxTable(block.header, block.rows), new Paragraph({ text: '' }));
    } else if (block.type === 'code') {
      out.push(new Paragraph({ children: [new TextRun({ text: block.text, font: 'Consolas', size: 18 })] }));
    }
  }
  return out;
}

export async function toDocx({ title, sections }: ExportInput) {
  const page = { size: { orientation: PageOrientation.LANDSCAPE } };
  const doc = new Document({
    creator: 'TriNexus AI',
    title,
    styles: { default: { document: { run: { font: 'Calibri', size: 21 } } } },
    sections: [
      {
        properties: { page },
        children: [
          new Paragraph({ text: '', spacing: { before: 2400 } }),
          new Paragraph({ text: title, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: `Generated ${new Date().toISOString().slice(0, 10)}`, color: '666666' })],
          }),
          new Paragraph({ text: '', spacing: { before: 600 } }),
          ...sections.map(
            (s, i) => new Paragraph({ alignment: AlignmentType.CENTER, text: `${i + 1}. ${s.title}` })
          ),
        ],
      },
      ...sections.map((section) => ({
        properties: { page },
        children: [
          new Paragraph({ text: section.title, heading: HeadingLevel.HEADING_1 }),
          ...(section.subtitle
            ? [new Paragraph({ children: [new TextRun({ text: section.subtitle, italics: true, color: '666666' })] })]
            : []),
          ...docxBlocks(withoutLeadingTitle(parseMarkdown(section.markdown))),
        ],
      })),
    ],
  });
  return Packer.toBuffer(doc);
}

/* ---------------------------------- XLSX ---------------------------------- */

function sheetName(base: string, used: Set<string>) {
  const clean = base.replace(/[\[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim() || 'Sheet';
  let name = clean.slice(0, 31);
  for (let n = 2; used.has(name.toLowerCase()); n++) {
    const suffix = ` (${n})`;
    name = clean.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(name.toLowerCase());
  return name;
}

function styleHeader(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${BRAND}` } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
}

function fitColumns(sheet: ExcelJS.Worksheet) {
  sheet.columns.forEach((column) => {
    let width = 10;
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      width = Math.max(width, Math.min(60, String(cell.value ?? '').length + 2));
    });
    column.width = width;
  });
}

function cellValue(text: string): string | number {
  return /^-?\d+(\.\d+)?$/.test(text) && text.length < 15 ? Number(text) : text;
}

export async function toXlsx({ title, sections }: ExportInput) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'TriNexus AI';
  const used = new Set<string>();

  const overview = workbook.addWorksheet(sheetName('Overview', used));
  overview.addRow([title]).font = { bold: true, size: 16, color: { argb: `FF${BRAND}` } };
  overview.addRow([`Generated ${new Date().toISOString().slice(0, 10)}`]);
  overview.addRow([]);
  styleHeader(overview.addRow(['#', 'Deliverable', 'Details', 'Sheets']));

  for (const [index, section] of sections.entries()) {
    const blocks = withoutLeadingTitle(parseMarkdown(section.markdown));
    const tables: { heading: string; header: string[]; rows: string[][] }[] = [];
    const notes: string[][] = [];
    let heading = section.title;

    for (const block of blocks) {
      if (block.type === 'heading') {
        heading = block.text;
        notes.push([block.text]);
      } else if (block.type === 'table') {
        tables.push({ heading, header: block.header, rows: block.rows });
      } else if (block.type === 'paragraph') {
        notes.push(['', plain(block.runs)]);
      } else if (block.type === 'list') {
        block.items.forEach((item) => notes.push(['', `${'  '.repeat(item.level)}${item.marker} ${plain(item.runs)}`]));
      } else if (block.type === 'code') {
        notes.push(['', block.text]);
      }
    }

    const names: string[] = [];
    for (const table of tables) {
      const label = tables.length === 1 ? section.title : `${section.title} - ${table.heading}`;
      const sheet = workbook.addWorksheet(sheetName(label, used));
      names.push(sheet.name);
      styleHeader(sheet.addRow(table.header));
      table.rows.forEach((row) => {
        const added = sheet.addRow(row.map(cellValue));
        added.alignment = { vertical: 'top', wrapText: true };
      });
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: table.header.length } };
      fitColumns(sheet);
    }

    if (notes.length) {
      const sheet = workbook.addWorksheet(sheetName(`${section.title} - Notes`, used));
      names.push(sheet.name);
      notes.forEach((row) => {
        const added = sheet.addRow(row);
        if (row.length === 1) added.font = { bold: true, color: { argb: `FF${BRAND}` } };
        added.alignment = { wrapText: true, vertical: 'top' };
      });
      sheet.getColumn(1).width = 30;
      sheet.getColumn(2).width = 110;
    }

    overview.addRow([index + 1, section.title, section.subtitle ?? '', names.join(', ')]);
  }
  fitColumns(overview);
  overview.getColumn(1).width = 6;

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/* ---------------------------------- PPTX ---------------------------------- */

const SLIDE_W = 13.33;
const MAX_BULLETS = 9;
const MAX_BULLET_CHARS = 260;
const CODE_LINES = 32;

type Bullet = { text: string; level: number; bold?: boolean };

function clipText(text: string) {
  const oneLine = text.replace(/\s*\n\s*/g, ' ');
  return oneLine.length > MAX_BULLET_CHARS ? `${oneLine.slice(0, MAX_BULLET_CHARS - 1)}…` : oneLine;
}

export async function toPptx({ title, sections }: ExportInput) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = title;

  pptx.defineSlideMaster({
    title: 'CONTENT',
    background: { color: 'FFFFFF' },
    objects: [{ rect: { x: 0, y: 0, w: SLIDE_W, h: 0.12, fill: { color: BRAND } } }],
    slideNumber: { x: 12.5, y: 7.0, fontSize: 10, color: '888888' },
  });

  const cover = pptx.addSlide();
  cover.background = { color: BRAND };
  cover.addText(title, { x: 0.8, y: 2.4, w: 11.7, h: 1.4, fontSize: 36, bold: true, color: 'FFFFFF' });
  cover.addText(sections.map((s) => s.title).join('  •  '), {
    x: 0.8, y: 3.9, w: 11.7, h: 1, fontSize: 14, color: ACCENT,
  });

  const heading = (slide: PptxGenJS.Slide, text: string) =>
    slide.addText(text, { x: 0.5, y: 0.3, w: 12.3, h: 0.7, fontSize: 24, bold: true, color: BRAND });

  for (const section of sections) {
    const divider = pptx.addSlide();
    divider.background = { color: ACCENT };
    divider.addText(section.title, { x: 0.8, y: 2.6, w: 11.7, h: 1.2, fontSize: 34, bold: true, color: BRAND });
    if (section.subtitle) {
      divider.addText(section.subtitle, { x: 0.8, y: 3.8, w: 11.7, h: 0.6, fontSize: 16, color: '444444' });
    }

    let current = section.title;
    let bullets: Bullet[] = [];

    const flush = () => {
      for (let i = 0; i < bullets.length; i += MAX_BULLETS) {
        const slide = pptx.addSlide({ masterName: 'CONTENT' });
        heading(slide, i === 0 ? current : `${current} (cont.)`);
        slide.addText(
          bullets.slice(i, i + MAX_BULLETS).map((b) => ({
            text: b.text,
            options: { bullet: !b.bold, bold: b.bold, indentLevel: b.level, breakLine: true },
          })),
          { x: 0.5, y: 1.1, w: 12.3, h: 5.8, fontSize: 15, valign: 'top', color: '222222', paraSpaceAfter: 6 }
        );
      }
      bullets = [];
    };

    for (const block of withoutLeadingTitle(parseMarkdown(section.markdown))) {
      if (block.type === 'heading') {
        if (block.depth <= 2) {
          flush();
          current = block.text;
        } else {
          bullets.push({ text: block.text, level: 0, bold: true });
        }
      } else if (block.type === 'paragraph') {
        const text = plain(block.runs);
        if (text) bullets.push({ text: clipText(text), level: 0 });
      } else if (block.type === 'list') {
        block.items.forEach((item) =>
          bullets.push({ text: clipText(plain(item.runs)), level: Math.min(item.level, 3) })
        );
      } else if (block.type === 'code') {
        flush();
        const lines = block.text.split('\n');
        for (let i = 0; i < lines.length; i += CODE_LINES) {
          const slide = pptx.addSlide({ masterName: 'CONTENT' });
          heading(slide, i === 0 ? current : `${current} (cont.)`);
          slide.addText(lines.slice(i, i + CODE_LINES).join('\n'), {
            x: 0.5, y: 1.1, w: 12.3, h: 5.9, fontFace: 'Consolas', fontSize: 10, valign: 'top',
            color: '222222', fill: { color: 'F4F6FA' }, margin: 8,
          });
        }
      } else if (block.type === 'table') {
        flush();
        const slide = pptx.addSlide({ masterName: 'CONTENT' });
        heading(slide, current);
        const headerRow = block.header.map((text) => ({
          text,
          options: { bold: true, color: 'FFFFFF', fill: { color: BRAND } },
        }));
        const rows = block.rows.map((row) => row.map((text) => ({ text: clipText(text) })));
        slide.addTable([headerRow, ...rows], {
          x: 0.5,
          y: 1.1,
          w: 12.3,
          fontSize: block.header.length > 8 ? 8 : 10,
          border: { type: 'solid', pt: 0.5, color: 'BFBFBF' },
          valign: 'top',
          autoPage: true,
          autoPageRepeatHeader: true,
          autoPageSlideStartY: 1.1,
          newSlideStartY: 1.1,
        } as PptxGenJS.TableProps);
      }
    }
    flush();
  }

  return (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
}
