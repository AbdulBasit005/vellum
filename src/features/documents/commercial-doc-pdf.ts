import "server-only";

import { breakLongTokens } from "@/features/documents/blocks";
import {
  documentFontsAvailable,
  FONT_MEDIUM,
  FONT_REGULAR,
  FONT_SERIF,
} from "@/features/documents/fonts";
import { hexToRgb, type PdfBrandOptions } from "@/features/organization/brand";
import { formatMoney } from "@/lib/format";

export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;
export const MARGIN_X = 54;
export const CONTENT_TOP = 54;
export const CONTENT_BOTTOM = 52;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

export const INK: [number, number, number] = [15 / 255, 23 / 255, 42 / 255];
export const MUTED: [number, number, number] = [100 / 255, 116 / 255, 139 / 255];
export const SEAL: [number, number, number] = [42 / 255, 70 / 255, 56 / 255];
export const LINE: [number, number, number] = [226 / 255, 232 / 255, 240 / 255];
export const SOFT: [number, number, number] = [248 / 255, 250 / 255, 252 / 255];

export type FontName = "regular" | "medium" | "serif";

export type PdfDoc = PDFKit.PDFDocument & {
  switchToPage: (n: number) => PDFKit.PDFDocument;
  bufferedPageRange: () => { start: number; count: number };
};

export function prepareFonts(doc: PDFKit.PDFDocument) {
  if (documentFontsAvailable()) {
    doc.registerFont("regular", FONT_REGULAR);
    doc.registerFont("medium", FONT_MEDIUM);
    doc.registerFont("serif", FONT_SERIF);
    return;
  }
  doc.registerFont("regular", "Helvetica");
  doc.registerFont("medium", "Helvetica-Bold");
  doc.registerFont("serif", "Times-Bold");
}

export function setFont(
  doc: PDFKit.PDFDocument,
  name: FontName,
  size: number,
  color: [number, number, number] = INK,
) {
  doc.font(name).fontSize(size).fillColor(color);
}

export function wrapped(text: string) {
  return breakLongTokens(text);
}

export function remaining(doc: PDFKit.PDFDocument) {
  return PAGE_HEIGHT - CONTENT_BOTTOM - doc.y;
}

export function ensureSpace(doc: PDFKit.PDFDocument, needed: number) {
  if (remaining(doc) < needed) {
    doc.addPage();
    doc.x = MARGIN_X;
    doc.y = CONTENT_TOP;
  }
}

export function brandSeal(brand?: PdfBrandOptions): [number, number, number] {
  return hexToRgb(brand?.brandColor) ?? SEAL;
}

export function moneyWithCurrency(cents: number, currency: string) {
  const formatted = formatMoney(cents, currency);
  // Some locales already include the currency code (e.g. "PKR 1,000.00").
  if (formatted.toUpperCase().includes(currency.toUpperCase())) return formatted;
  return `${formatted} ${currency}`;
}

export function drawLogoTopRight(doc: PDFKit.PDFDocument, brand: PdfBrandOptions | undefined, titleY: number) {
  if (!brand?.logoBytes) return;
  try {
    const maxW = 96;
    const maxH = 36;
    doc.image(brand.logoBytes, MARGIN_X + CONTENT_WIDTH - maxW, titleY, {
      fit: [maxW, maxH],
      align: "right",
      valign: "center",
    });
  } catch {
    // Invalid image bytes — skip logo rather than failing the PDF.
  }
}

export function drawDocumentTitle(doc: PDFKit.PDFDocument, title: string, brand?: PdfBrandOptions) {
  const titleY = doc.y;
  setFont(doc, "medium", 28, INK);
  doc.text(title, MARGIN_X, titleY, { width: CONTENT_WIDTH * 0.7, lineGap: 0 });
  drawLogoTopRight(doc, brand, titleY);
  doc.x = MARGIN_X;
  doc.y = Math.max(doc.y, titleY + 40);
}

/** Small muted label over a stronger value — Stripe meta stack. */
export function drawLabeledValue(
  doc: PDFKit.PDFDocument,
  label: string,
  value: string,
  options: { x?: number; width?: number; gap?: number } = {},
) {
  const x = options.x ?? MARGIN_X;
  const width = options.width ?? CONTENT_WIDTH * 0.45;
  const gap = options.gap ?? 10;
  let y = doc.y;
  setFont(doc, "regular", 9, MUTED);
  const labelH = doc.heightOfString(wrapped(label), { width, lineGap: 1 });
  doc.text(wrapped(label), x, y, { width, lineGap: 1 });
  y += labelH + 2;
  setFont(doc, "medium", 10, INK);
  const valueH = doc.heightOfString(wrapped(value || "—"), { width, lineGap: 1.5 });
  doc.text(wrapped(value || "—"), x, y, { width, lineGap: 1.5 });
  doc.x = MARGIN_X;
  doc.y = y + valueH + gap;
}

export function drawPartyColumns(
  doc: PDFKit.PDFDocument,
  left: { label: string; lines: string[] },
  right: { label: string; lines: string[] },
) {
  ensureSpace(doc, 72);
  const colW = CONTENT_WIDTH / 2 - 10;
  const rightX = MARGIN_X + CONTENT_WIDTH / 2 + 10;
  const labelY = doc.y;

  setFont(doc, "medium", 8, MUTED);
  doc.text(left.label.toUpperCase(), MARGIN_X, labelY, { width: colW, characterSpacing: 0.4 });
  doc.text(right.label.toUpperCase(), rightX, labelY, { width: colW, characterSpacing: 0.4 });

  const bodyY = labelY + 14;
  const leftBody = left.lines.filter(Boolean).join("\n") || "—";
  const rightBody = right.lines.filter(Boolean).join("\n") || "—";
  setFont(doc, "regular", 10, INK);
  const leftH = doc.heightOfString(wrapped(leftBody), { width: colW, lineGap: 2 });
  const rightH = doc.heightOfString(wrapped(rightBody), { width: colW, lineGap: 2 });
  doc.text(wrapped(leftBody), MARGIN_X, bodyY, { width: colW, lineGap: 2 });
  doc.text(wrapped(rightBody), rightX, bodyY, { width: colW, lineGap: 2 });
  doc.x = MARGIN_X;
  doc.y = bodyY + Math.max(leftH, rightH) + 18;
}

export function drawHeroAmount(doc: PDFKit.PDFDocument, text: string, brand?: PdfBrandOptions) {
  const seal = brandSeal(brand);
  ensureSpace(doc, 36);
  setFont(doc, "medium", 16, seal);
  doc.text(wrapped(text), MARGIN_X, doc.y, { width: CONTENT_WIDTH, lineGap: 2 });
  doc.moveDown(0.55);
}

/**
 * Hairline row table — header labels, no filled boxes or vertical rules.
 * Cells are drawn at absolute coordinates so multi-line descriptions cannot
 * shift Qty / Unit price / Amount off their columns.
 */
export function drawHairlineTable(
  doc: PDFKit.PDFDocument,
  headers: string[],
  rows: string[][],
  widths: number[],
  options: { alignRightFrom?: number; gutter?: number } = {},
) {
  const alignRightFrom = options.alignRightFrom ?? 1;
  const gutter = options.gutter ?? 10;
  const padY = 9;
  const colCount = headers.length;
  const usable = CONTENT_WIDTH - gutter * Math.max(0, colCount - 1);
  const scale = usable / widths.reduce((sum, width) => sum + width, 0);
  const colWidths = widths.map((width) => width * scale);

  const fontFor = (header: boolean) =>
    ({
      name: (header ? "medium" : "regular") as FontName,
      size: header ? 8 : 9.5,
      color: header ? MUTED : INK,
    }) as const;

  const cellText = (raw: string, header: boolean) =>
    wrapped(header ? raw.toUpperCase() : raw || " ");

  const measureRow = (cells: string[], header: boolean) => {
    const font = fontFor(header);
    setFont(doc, font.name, font.size, font.color);
    let max = 12;
    for (let i = 0; i < colCount; i += 1) {
      max = Math.max(
        max,
        doc.heightOfString(cellText(cells[i] || "", header), {
          width: colWidths[i],
          lineGap: 1.5,
        }),
      );
    }
    return max + padY * 2;
  };

  const drawCells = (cells: string[], top: number, header: boolean, rowH: number) => {
    const font = fontFor(header);
    let x = MARGIN_X;
    const textY = top + padY;
    const textHeight = Math.max(12, rowH - padY * 2);
    for (let i = 0; i < colCount; i += 1) {
      setFont(doc, font.name, font.size, font.color);
      doc.text(cellText(cells[i] || "", header), x, textY, {
        width: colWidths[i],
        align: i >= alignRightFrom ? "right" : "left",
        lineGap: 1.5,
        // Keep the cursor from advancing into the next column's lane.
        height: textHeight,
        ellipsis: false,
      });
      // Absolute cell drawing — reset cursor so the next column stays aligned.
      doc.x = MARGIN_X;
      doc.y = top;
      x += colWidths[i] + gutter;
    }
    doc.x = MARGIN_X;
    doc.y = top + rowH;
  };

  const hairline = (y: number, weight = 0.7) => {
    doc
      .moveTo(MARGIN_X, y)
      .lineTo(MARGIN_X + CONTENT_WIDTH, y)
      .strokeColor(LINE)
      .lineWidth(weight)
      .stroke();
  };

  const headerH = measureRow(headers, true);
  ensureSpace(doc, headerH + 4);
  let y = doc.y;
  hairline(y, 0.8);
  drawCells(headers, y, true, headerH);
  y += headerH;
  hairline(y, 0.9);
  doc.x = MARGIN_X;
  doc.y = y;

  for (const row of rows) {
    const rowH = measureRow(row, false);
    ensureSpace(doc, rowH + 2);
    y = doc.y;
    drawCells(row, y, false, rowH);
    y += rowH;
    hairline(y, 0.6);
    doc.x = MARGIN_X;
    doc.y = y;
  }
  doc.y += 10;
}

export function drawTotalsBlock(
  doc: PDFKit.PDFDocument,
  rows: Array<{ label: string; value: string; emphasize?: boolean }>,
  brand?: PdfBrandOptions,
) {
  const seal = brandSeal(brand);
  const labelW = CONTENT_WIDTH * 0.58;
  const valueW = CONTENT_WIDTH * 0.42;
  const valueX = MARGIN_X + labelW;

  for (const row of rows) {
    ensureSpace(doc, 22);
    const y = doc.y;
    if (row.emphasize) {
      doc
        .moveTo(valueX - 8, y - 4)
        .lineTo(MARGIN_X + CONTENT_WIDTH, y - 4)
        .strokeColor(LINE)
        .lineWidth(0.8)
        .stroke();
      setFont(doc, "medium", 10, INK);
      doc.text(row.label, valueX - 8, y + 4, { width: labelW * 0.55, align: "left" });
      setFont(doc, "medium", 11, seal);
      doc.text(row.value, valueX, y + 4, { width: valueW, align: "right" });
      doc.y = y + 22;
    } else {
      setFont(doc, "regular", 9.5, MUTED);
      doc.text(row.label, valueX - 8, y, { width: labelW * 0.55, align: "left" });
      setFont(doc, "regular", 9.5, INK);
      doc.text(row.value, valueX, y, { width: valueW, align: "right" });
      doc.y = y + 16;
    }
  }
  doc.x = MARGIN_X;
}

export function drawSectionText(
  doc: PDFKit.PDFDocument,
  title: string,
  body: string,
  brand?: PdfBrandOptions,
) {
  const seal = brandSeal(brand);
  ensureSpace(doc, 40);
  let y = doc.y;
  setFont(doc, "medium", 9, seal);
  const titleH = doc.heightOfString(title, { width: CONTENT_WIDTH });
  doc.text(title, MARGIN_X, y, { width: CONTENT_WIDTH });
  y += titleH + 3;
  setFont(doc, "regular", 9, MUTED);
  const bodyH = doc.heightOfString(wrapped(body), { width: CONTENT_WIDTH, lineGap: 2 });
  doc.text(wrapped(body), MARGIN_X, y, { width: CONTENT_WIDTH, lineGap: 2 });
  doc.x = MARGIN_X;
  doc.y = y + bodyH + 10;
}

/** Emphasized bank / payment panel with tinted background and bold values. */
export function drawHighlightedPanel(
  doc: PDFKit.PDFDocument,
  title: string,
  lines: string[],
  brand?: PdfBrandOptions,
) {
  const seal = brandSeal(brand);
  const padX = 14;
  const padY = 12;
  const accentW = 4;
  const textX = MARGIN_X + padX + accentW;
  const innerW = CONTENT_WIDTH - padX * 2 - accentW;
  const cleanLines = lines.map((line) => line.trim()).filter(Boolean);
  const body = cleanLines.join("\n") || "—";

  setFont(doc, "medium", 9, seal);
  const titleH = doc.heightOfString(title.toUpperCase(), { width: innerW, characterSpacing: 0.6 });
  setFont(doc, "medium", 11, INK);
  const bodyH = doc.heightOfString(wrapped(body), { width: innerW, lineGap: 3.5 });
  const boxH = padY * 2 + titleH + 8 + bodyH;

  ensureSpace(doc, boxH + 12);
  const y = doc.y;

  // PDFKit: set color before building the path.
  doc.fillColor("#F3F6F4");
  doc.rect(MARGIN_X, y, CONTENT_WIDTH, boxH);
  doc.fill();

  doc.fillColor(seal);
  doc.rect(MARGIN_X, y, accentW, boxH);
  doc.fill();

  doc.strokeColor("#D7E0DA");
  doc.lineWidth(1);
  doc.rect(MARGIN_X, y, CONTENT_WIDTH, boxH);
  doc.stroke();

  setFont(doc, "medium", 9, seal);
  doc.text(title.toUpperCase(), textX, y + padY, {
    width: innerW,
    characterSpacing: 0.6,
  });

  let textY = y + padY + titleH + 8;
  setFont(doc, "medium", 11, INK);
  for (const line of cleanLines.length > 0 ? cleanLines : ["—"]) {
    const lineH = doc.heightOfString(wrapped(line), { width: innerW, lineGap: 1 });
    doc.text(wrapped(line), textX, textY, { width: innerW, lineGap: 1 });
    textY += lineH + 3.5;
  }

  doc.x = MARGIN_X;
  doc.y = y + boxH + 14;
}

export function stampCommercialFooter(
  doc: PdfDoc,
  meta: { organizationName: string; leftMeta: string; docLabel: string },
  brand?: PdfBrandOptions,
) {
  const seal = brandSeal(brand);
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    doc
      .moveTo(MARGIN_X, PAGE_HEIGHT - 40)
      .lineTo(MARGIN_X + CONTENT_WIDTH, PAGE_HEIGHT - 40)
      .strokeColor(LINE)
      .lineWidth(0.6)
      .stroke();
    setFont(doc, "regular", 7.5, MUTED);
    doc.text(wrapped(`${meta.organizationName} · ${meta.docLabel}`), MARGIN_X, PAGE_HEIGHT - 32, {
      width: CONTENT_WIDTH * 0.55,
      height: 12,
      ellipsis: true,
    });
    doc.text(wrapped(meta.leftMeta), MARGIN_X + CONTENT_WIDTH * 0.55, PAGE_HEIGHT - 32, {
      width: CONTENT_WIDTH * 0.28,
      height: 12,
      ellipsis: true,
      align: "right",
    });
    setFont(doc, "regular", 7.5, seal);
    doc.text(`${i + 1} / ${range.count}`, MARGIN_X, PAGE_HEIGHT - 32, {
      width: CONTENT_WIDTH,
      align: "right",
      height: 12,
    });
  }
}
