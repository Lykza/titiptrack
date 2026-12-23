/**
 * Pure TypeScript PDF 1.4 builder using built-in Type1 Helvetica / Helvetica-Bold
 * fonts (WinAnsiEncoding) with automatic pagination and exact byte-offset xref.
 */

const PAGE_WIDTH = 595.28; // A4 width in pt
const PAGE_HEIGHT = 841.89; // A4 height in pt
const MARGIN_LEFT = 40;
const MARGIN_RIGHT = 40;
const MARGIN_TOP = 44;
const MARGIN_BOTTOM = 48;

export const PDF_CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;
export const PDF_LEFT = MARGIN_LEFT;
export const PDF_RIGHT = PAGE_WIDTH - MARGIN_RIGHT;

export function sanitizePdfText(raw: string): string {
  return raw
    .replace(/\u00A0/g, ' ')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapePdfLiteral(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function approxCharWidth(ch: string, bold: boolean): number {
  const scale = bold ? 1.06 : 1.0;
  if ('iljtIf.,:;!| '.includes(ch)) return 0.28 * scale;
  if ('mwMW@%'.includes(ch)) return 0.82 * scale;
  if (ch >= 'A' && ch <= 'Z') return 0.66 * scale;
  if (ch >= '0' && ch <= '9') return 0.56 * scale;
  return 0.52 * scale;
}

export function estimatePdfTextWidth(text: string, fontSize: number, bold = false): number {
  let sum = 0;
  for (const ch of text) {
    sum += approxCharWidth(ch, bold);
  }
  return sum * fontSize;
}

export function wrapPdfText(
  raw: string,
  maxWidth: number,
  fontSize: number,
  bold = false
): string[] {
  const clean = sanitizePdfText(raw);
  if (!clean) return [''];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estimatePdfTextWidth(candidate, fontSize, bold) <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      if (estimatePdfTextWidth(word, fontSize, bold) <= maxWidth) {
        current = word;
      } else {
        // Hard-break very long tokens
        let chunk = '';
        for (const ch of word) {
          if (estimatePdfTextWidth(chunk + ch, fontSize, bold) > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

export class PdfDocumentBuilder {
  private pages: string[][] = [];
  private cursorY = PAGE_HEIGHT - MARGIN_TOP;

  constructor() {
    this.addPage();
  }

  get y(): number {
    return this.cursorY;
  }

  set y(nextY: number) {
    this.cursorY = nextY;
  }

  addPage(): void {
    this.pages.push([]);
    this.cursorY = PAGE_HEIGHT - MARGIN_TOP;
  }

  ensureSpace(requiredHeight: number): void {
    if (this.cursorY - requiredHeight < MARGIN_BOTTOM) {
      this.addPage();
    }
  }

  private currentOps(): string[] {
    return this.pages[this.pages.length - 1];
  }

  drawText(
    x: number,
    y: number,
    rawText: string,
    opts: { size?: number; bold?: boolean; gray?: number } = {}
  ): void {
    const size = opts.size ?? 10;
    const font = opts.bold ? 'F2' : 'F1';
    const gray = opts.gray ?? 0.06;
    const text = escapePdfLiteral(sanitizePdfText(rawText));

    this.currentOps().push(
      `BT /${font} ${size} Tf ${gray.toFixed(2)} g 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${text}) Tj ET`
    );
  }

  drawRightText(
    rightX: number,
    y: number,
    rawText: string,
    opts: { size?: number; bold?: boolean; gray?: number } = {}
  ): void {
    const size = opts.size ?? 10;
    const bold = opts.bold ?? false;
    const clean = sanitizePdfText(rawText);
    const width = estimatePdfTextWidth(clean, size, bold);
    this.drawText(Math.max(MARGIN_LEFT, rightX - width), y, clean, opts);
  }

  drawLine(x1: number, y1: number, x2: number, y2: number, gray = 0.85, width = 0.75): void {
    this.currentOps().push(
      `q ${gray.toFixed(2)} G ${width.toFixed(2)} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q`
    );
  }

  drawRect(x: number, y: number, w: number, h: number, fillGray = 0.96): void {
    this.currentOps().push(
      `q ${fillGray.toFixed(2)} g ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`
    );
  }

  drawWrappedText(
    x: number,
    rawText: string,
    maxWidth: number,
    opts: { size?: number; bold?: boolean; gray?: number; lineHeight?: number } = {}
  ): void {
    const size = opts.size ?? 9.5;
    const lineHeight = opts.lineHeight ?? size + 4;
    const lines = wrapPdfText(rawText, maxWidth, size, opts.bold);
    for (const line of lines) {
      this.ensureSpace(lineHeight);
      this.drawText(x, this.cursorY, line, opts);
      this.cursorY -= lineHeight;
    }
  }

  build(footerLabel: string): Buffer {
    const totalPages = this.pages.length;

    // Stamp page footers on all pages before serializing
    for (let i = 0; i < totalPages; i++) {
      const ops = this.pages[i];
      const footerY = 26;
      ops.push(
        `q 0.85 G 0.50 w ${MARGIN_LEFT.toFixed(2)} ${(footerY + 10).toFixed(2)} m ${PDF_RIGHT.toFixed(2)} ${(footerY + 10).toFixed(2)} l S Q`
      );
      const cleanFooter = escapePdfLiteral(sanitizePdfText(footerLabel));
      ops.push(
        `BT /F1 8 Tf 0.45 g 1 0 0 1 ${MARGIN_LEFT.toFixed(2)} ${footerY.toFixed(2)} Tm (${cleanFooter}) Tj ET`
      );
      const pageLabel = escapePdfLiteral(`Halaman ${i + 1} dari ${totalPages}`);
      const pw = estimatePdfTextWidth(`Halaman ${i + 1} dari ${totalPages}`, 8, false);
      ops.push(
        `BT /F1 8 Tf 0.45 g 1 0 0 1 ${(PDF_RIGHT - pw).toFixed(2)} ${footerY.toFixed(2)} Tm (${pageLabel}) Tj ET`
      );
    }

    const objects: string[] = [];
    // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold
    objects.push('<< /Type /Catalog /Pages 2 0 R >>');

    const pageObjNums: number[] = [];
    const pageContentPairs: { pageNum: number; contentNum: number; stream: string }[] = [];

    let nextObjNum = 5;
    for (const ops of this.pages) {
      const pageNum = nextObjNum++;
      const contentNum = nextObjNum++;
      pageObjNums.push(pageNum);
      pageContentPairs.push({
        pageNum,
        contentNum,
        stream: ops.join('\n'),
      });
    }

    objects.push(
      `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${totalPages} >>`
    );
    objects.push(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
    );
    objects.push(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
    );

    for (const pair of pageContentPairs) {
      objects.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pair.contentNum} 0 R >>`
      );
      const byteLen = Buffer.byteLength(pair.stream, 'latin1');
      objects.push(`<< /Length ${byteLen} >>\nstream\n${pair.stream}\nendstream`);
    }

    const chunks: string[] = ['%PDF-1.4\n'];
    const offsets: number[] = [0];
    let currentOffset = Buffer.byteLength(chunks[0], 'latin1');

    for (let i = 0; i < objects.length; i++) {
      offsets.push(currentOffset);
      const objStr = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
      chunks.push(objStr);
      currentOffset += Buffer.byteLength(objStr, 'latin1');
    }

    const xrefStart = currentOffset;
    const xrefLines = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n'];
    for (let i = 1; i <= objects.length; i++) {
      xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    xrefLines.push(
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
    );

    chunks.push(xrefLines.join(''));
    return Buffer.from(chunks.join(''), 'latin1');
  }
}
