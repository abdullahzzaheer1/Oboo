/**
 * Quotations and invoices as PDF files, drawn with pdfkit: a deep orange band with the company's
 * name, who it is for, the lines, and what they add up to. Long documents flow onto more pages,
 * and the table's heading is drawn again on each.
 *
 * The built-in PDF fonts know Western European letters only. Other letters print as "?"; a
 * font with more scripts can replace Helvetica later without changing anything else here.
 */
import { BRAND, fromCents, lineDiscountCents, toCents } from '@oboo/shared';
import PDFDocument from 'pdfkit';

export interface PdfLine {
  description: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
  subtotal: string;
}

export interface PdfInput {
  /** "Quotation", "Sales order", "Invoice"... */
  title: string;
  number: string;
  company: string;
  customer: {
    name: string;
    street?: string | null;
    city?: string | null;
    zip?: string | null;
    country?: string | null;
    email?: string | null;
    taxId?: string | null;
  };
  /** Dates and other short facts, shown beside the customer. */
  facts: [label: string, value: string][];
  currency: string;
  lines: PdfLine[];
  totals: { untaxed: string; tax: string; total: string; paid?: string };
  notes?: string | null;
  /** The last words, such as "Valid for 30 days" or "Please pay by 15 January". */
  closing: string;
}

const DEEP = '#b94305';
const MAIN = '#f26a1b';
const SOFT = '#fff1e6';
const INK = '#2a1608';
const MUTED = '#7a6658';
const RULE = '#f0e2d8';

const SPECIAL = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
/** Letters the built-in fonts cannot draw become "?", instead of garbage. */
const printable = (s: string) =>
  [...s.replace(/\r\n?/g, '\n')]
    .map((c) => (c === '\n' || (c >= ' ' && c <= 'ÿ' && c !== '\u007f') || SPECIAL.has(c) ? c : '?'))
    .join('');

/** Always two decimals on paper: some currencies print whole numbers and would hide cents. */
export function pdfMoney(value: string, currency: string): string {
  const amount = toCents(value) / 100;
  const format = (currencyDisplay: 'symbol' | 'code') =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  const symbol = format('symbol');
  return printable(symbol) === symbol ? symbol : format('code');
}

const number = (value: string | number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(Number(value));

const countryName = (code?: string | null) => {
  if (!code) return null;
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};

export function documentPdf(input: PdfInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 48, bottom: 48, left: 48, right: 48 },
    info: { Title: printable(`${input.title} ${input.number}`), Author: printable(input.company) },
    bufferPages: true,
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = 48;
  const width = doc.page.width - 96;
  const right = left + width;
  const bottom = () => doc.page.height - 70;
  const text = (s: string) => printable(s);
  const money = (v: string) => pdfMoney(v, input.currency);

  // ---------- the band ----------
  doc.rect(0, 0, doc.page.width, 118).fill(DEEP);
  doc.rect(0, 118, doc.page.width, 6).fill(MAIN);
  // Drawn suns and rings, so the paper feels like the rest of the app.
  doc.save().opacity(0.18);
  doc.circle(doc.page.width - 40, 10, 70).fill('#ffffff');
  doc.circle(doc.page.width - 150, 110, 26).fill('#ffd2b0');
  doc.restore();
  doc.save().opacity(0.35).lineWidth(2);
  doc.circle(doc.page.width - 210, 34, 14).stroke('#ffffff');
  doc.restore();
  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(22)
    .text(text(input.company), left, 38, { width: width * 0.58, height: 56, ellipsis: true });
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(text(input.title.toUpperCase()), left + width * 0.6, 40, { width: width * 0.4, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(20)
    .text(text(input.number), left + width * 0.6, 58, { width: width * 0.4, align: 'right' });

  // ---------- who it is for, and the facts ----------
  let y = 148;
  doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(9).text('FOR', left, y);
  const c = input.customer;
  const place = [c.zip, c.city].filter(Boolean).join(' ');
  const address = [c.street, place, countryName(c.country)].filter(Boolean) as string[];
  doc
    .fillColor(INK)
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(text(c.name), left, y + 14, { width: width * 0.55 });
  doc.font('Helvetica').fontSize(10).fillColor(INK);
  for (const line of address) doc.text(text(line), { width: width * 0.55 });
  doc.fillColor(MUTED);
  if (c.email) doc.text(text(c.email), { width: width * 0.55 });
  if (c.taxId) doc.text(text(`Tax number: ${c.taxId}`), { width: width * 0.55 });
  const leftEnd = doc.y;

  let fy = y + 14;
  const factX = left + width * 0.6;
  const factW = width * 0.4;
  for (const [label, value] of input.facts) {
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(10)
      .text(text(label), factX, fy, { width: factW / 2 });
    doc
      .fillColor(INK)
      .font('Helvetica-Bold')
      .text(text(value), factX + factW / 2, fy, { width: factW / 2, align: 'right' });
    fy += 17;
  }
  y = Math.max(leftEnd, fy) + 22;

  // ---------- the lines ----------
  const anyDiscount = input.lines.some((l) => Number(l.discount) > 0);
  const anyTax = input.lines.some((l) => Number(l.taxRate) > 0);
  const cols: { key: string; label: string; w: number; align: 'left' | 'right' }[] = [
    { key: 'description', label: 'Description', w: 0, align: 'left' },
    { key: 'quantity', label: 'Qty', w: 44, align: 'right' },
    { key: 'unitPrice', label: 'Unit price', w: 92, align: 'right' },
    ...(anyDiscount ? [{ key: 'discount', label: 'Disc.', w: 44, align: 'right' as const }] : []),
    ...(anyTax ? [{ key: 'taxRate', label: 'Tax', w: 40, align: 'right' as const }] : []),
    { key: 'subtotal', label: 'Amount', w: 104, align: 'right' },
  ];
  cols[0].w = width - cols.slice(1).reduce((s, col) => s + col.w, 0);
  const pad = 8;

  const header = () => {
    doc.roundedRect(left, y, width, 24, 6).fill(SOFT);
    let x = left;
    doc.fillColor(DEEP).font('Helvetica-Bold').fontSize(9);
    for (const col of cols) {
      doc.text(col.label.toUpperCase(), x + pad, y + 8, { width: col.w - pad * 2, align: col.align });
      x += col.w;
    }
    y += 30;
  };
  const newPage = () => {
    doc.addPage();
    y = 56;
  };
  header();

  for (const line of input.lines) {
    const cells: Record<string, string> = {
      description: text(line.description),
      quantity: number(line.quantity),
      unitPrice: money(line.unitPrice),
      discount: Number(line.discount) > 0 ? `${number(line.discount)}%` : '',
      taxRate: Number(line.taxRate) > 0 ? `${number(line.taxRate)}%` : '',
      subtotal: money(line.subtotal),
    };
    doc.font('Helvetica').fontSize(10);
    const h = Math.max(14, doc.heightOfString(cells.description, { width: cols[0].w - pad * 2 })) + 10;
    if (y + h > bottom()) {
      newPage();
      header();
    }
    let x = left;
    for (const col of cols) {
      doc
        .fillColor(col.key === 'description' || col.key === 'subtotal' ? INK : '#4d3b2f')
        .font(col.key === 'subtotal' ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(10)
        .text(cells[col.key], x + pad, y + 2, { width: col.w - pad * 2, align: col.align });
      x += col.w;
    }
    y += h;
    doc
      .moveTo(left, y - 4)
      .lineTo(right, y - 4)
      .lineWidth(0.7)
      .strokeColor(RULE)
      .stroke();
  }

  // ---------- what it adds up to ----------
  const saved = input.lines.reduce((s, l) => s + lineDiscountCents(l.quantity, l.unitPrice, l.discount), 0);
  const rows: [string, string, boolean?][] = [];
  if (saved > 0) rows.push(['Discount given', `- ${money(fromCents(saved))}`]);
  if (toCents(input.totals.tax) > 0) {
    rows.push(['Without tax', money(input.totals.untaxed)]);
    rows.push(['Tax', money(input.totals.tax)]);
  }
  rows.push(['Total', money(input.totals.total), true]);
  const paid = toCents(input.totals.paid ?? '0');
  if (paid > 0) {
    rows.push(['Paid', money(input.totals.paid!)]);
    rows.push(['Left to pay', money(fromCents(toCents(input.totals.total) - paid)), true]);
  }
  const boxW = 230;
  const boxX = right - boxW;
  const boxH = rows.length * 20 + 16;
  if (y + boxH + 10 > bottom()) newPage();
  y += 8;
  doc.roundedRect(boxX, y, boxW, boxH, 10).fill(SOFT);
  let ty = y + 10;
  for (const [label, value, strong] of rows) {
    doc
      .fillColor(strong ? DEEP : MUTED)
      .font(strong ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(strong ? 12 : 10)
      .text(label, boxX + 14, ty, { width: boxW / 2 - 14 });
    doc
      .fillColor(strong ? DEEP : INK)
      .text(value, boxX + boxW / 2, ty, { width: boxW / 2 - 14, align: 'right' });
    ty += 20;
  }
  y += boxH + 22;

  // ---------- words for the customer ----------
  for (const [label, body] of [
    ['NOTES', input.notes ?? ''],
    ['', input.closing],
  ] as const) {
    if (!body.trim()) continue;
    doc.font('Helvetica').fontSize(10);
    const h = doc.heightOfString(text(body), { width }) + (label ? 16 : 0);
    if (y + h > bottom()) newPage();
    if (label) {
      doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(9).text(label, left, y);
      y += 14;
    }
    doc.fillColor(INK).font('Helvetica').fontSize(10).text(text(body), left, y, { width });
    y = doc.y + 14;
  }

  // ---------- page footers ----------
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const fy2 = doc.page.height - 40;
    doc.page.margins.bottom = 0;
    doc
      .moveTo(left, fy2 - 8)
      .lineTo(right, fy2 - 8)
      .lineWidth(0.7)
      .strokeColor(RULE)
      .stroke();
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(8)
      .text(text(`${input.company} - ${input.title} ${input.number}`), left, fy2, {
        width: width * 0.7,
        lineBreak: false,
      });
    doc.text(`Page ${i - range.start + 1} of ${range.count}  -  ${BRAND.name}`, left + width * 0.6, fy2, {
      width: width * 0.4,
      align: 'right',
      lineBreak: false,
    });
  }
  doc.end();
  return done;
}

/** A file name a customer's computer is happy with, such as "Invoice INV-2026-0001.pdf". */
export const pdfFileName = (title: string, number: string) =>
  `${title} ${number}`.replace(/[^\w .-]+/g, '-').replace(/\s+/g, ' ') + '.pdf';
