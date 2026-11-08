import "server-only";

import PDFDocument from "pdfkit";
import { breakLongTokens } from "@/features/documents/blocks";
import {
  documentFontsAvailable,
  FONT_MEDIUM,
  FONT_REGULAR,
  FONT_SERIF,
} from "@/features/documents/fonts";
import { attachPdfTexture } from "@/features/documents/pdf-texture";
import type { QuotationPdfModel } from "@/features/quotations/service";
import { hexToRgb, type PdfBrandOptions } from "@/features/organization/brand";
import { formatDate, formatMoney } from "@/lib/format";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN_X = 56;
const CONTENT_TOP = 72;
const CONTENT_BOTTOM = 56;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const INK: [number, number, number] = [28 / 255, 25 / 255, 20 / 255];
const MUTED: [number, number, number] = [106 / 255, 99 / 255, 88 / 255];
const SEAL: [number, number, number] = [42 / 255, 70 / 255, 56 / 255];
const LINE: [number, number, number] = [201 / 255, 192 / 255, 174 / 255];
const PAPER: [number, number, number] = [250 / 255, 247 / 255, 240 / 255];

type FontName = "regular" | "medium" | "serif";

type PdfDoc = PDFKit.PDFDocument & {
  switchToPage: (n: number) => PDFKit.PDFDocument;
  bufferedPageRange: () => { start: number; count: number };
};

function prepareFonts(doc: PDFKit.PDFDocument) {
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

function setFont(doc: PDFKit.PDFDocument, name: FontName, size: number, color: [number, number, number] = INK) {
  doc.font(name).fontSize(size).fillColor(color);
}

function wrapped(text: string) {
  return breakLongTokens(text);
}

function remaining(doc: PDFKit.PDFDocument) {
  return PAGE_HEIGHT - CONTENT_BOTTOM - doc.y;
}

function ensureSpace(doc: PDFKit.PDFDocument, needed: number) {
  if (remaining(doc) < needed) {
    doc.addPage();
    doc.x = MARGIN_X;
    doc.y = CONTENT_TOP;
  }
}

function textBlock(
  doc: PDFKit.PDFDocument,
  text: string,
  options: { font?: FontName; size?: number; color?: [number, number, number]; lineGap?: number } = {},
) {
  const content = wrapped(text);
  setFont(doc, options.font ?? "regular", options.size ?? 10, options.color ?? INK);
  const lineGap = options.lineGap ?? 2.5;
  ensureSpace(doc, Math.min(doc.heightOfString(content, { width: CONTENT_WIDTH, lineGap }), 48));
  doc.text(content, MARGIN_X, doc.y, { width: CONTENT_WIDTH, lineGap, align: "left" });
}

function drawTable(
  doc: PDFKit.PDFDocument,
  headers: string[],
  rows: string[][],
  widths: number[],
  seal: [number, number, number] = SEAL,
) {
  const pad = 6;
  const drawRow = (cells: string[], header: boolean) => {
    setFont(doc, header ? "medium" : "regular", 9, header ? seal : INK);
    const heights = cells.map((cell, i) =>
      doc.heightOfString(wrapped(cell || " "), { width: widths[i] - pad * 2, lineGap: 1.5 }),
    );
    const rowHeight = Math.max(18, ...heights) + pad * 2;
    ensureSpace(doc, rowHeight + 2);
    const y = doc.y;
    let x = MARGIN_X;
    if (header) {
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowHeight).fillColor(PAPER).fill();
    }
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowHeight).strokeColor(LINE).lineWidth(0.6).stroke();
    for (let i = 0; i < cells.length; i += 1) {
      setFont(doc, header ? "medium" : "regular", 9, header ? seal : INK);
      doc.text(wrapped(cells[i] || ""), x + pad, y + pad, { width: widths[i] - pad * 2, lineGap: 1.5 });
      if (i > 0) {
        doc.moveTo(x, y).lineTo(x, y + rowHeight).strokeColor(LINE).lineWidth(0.6).stroke();
      }
      x += widths[i];
    }
    doc.x = MARGIN_X;
    doc.y = y + rowHeight;
  };

  drawRow(headers, true);
  for (const row of rows) drawRow(row, false);
}

function stampChrome(doc: PdfDoc, model: QuotationPdfModel, brand?: PdfBrandOptions) {
  const seal = hexToRgb(brand?.brandColor) ?? SEAL;
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    setFont(doc, "medium", 8, seal);
    doc.text(wrapped(model.organizationName), MARGIN_X, 32, {
      width: CONTENT_WIDTH / 2,
      height: 12,
      ellipsis: true,
    });
    setFont(doc, "regular", 8, MUTED);
    doc.text("Quotation", MARGIN_X + CONTENT_WIDTH / 2, 32, {
      width: CONTENT_WIDTH / 2,
      align: "right",
      height: 12,
    });
    doc.moveTo(MARGIN_X, 48).lineTo(MARGIN_X + CONTENT_WIDTH, 48).strokeColor(seal).lineWidth(1.1).stroke();
    const meta = [model.number, model.issuedAt ? formatDate(model.issuedAt) : "Draft"]
      .filter(Boolean)
      .join(" · ");
    doc
      .moveTo(MARGIN_X, PAGE_HEIGHT - 42)
      .lineTo(MARGIN_X + CONTENT_WIDTH, PAGE_HEIGHT - 42)
      .strokeColor(LINE)
      .lineWidth(0.6)
      .stroke();
    setFont(doc, "regular", 7.5, MUTED);
    doc.text(wrapped(meta), MARGIN_X, PAGE_HEIGHT - 36, {
      width: CONTENT_WIDTH * 0.7,
      height: 12,
      ellipsis: true,
    });
    doc.text(`Page ${i + 1} of ${range.count}`, MARGIN_X, PAGE_HEIGHT - 36, {
      width: CONTENT_WIDTH,
      align: "right",
      height: 12,
    });
  }
}

function drawLetterhead(doc: PDFKit.PDFDocument, model: QuotationPdfModel, brand?: PdfBrandOptions) {
  const seal = hexToRgb(brand?.brandColor) ?? SEAL;
  if (brand?.logoBytes) {
    try {
      doc.image(brand.logoBytes, MARGIN_X, doc.y, { height: 36, fit: [120, 36] });
      doc.y += 44;
    } catch {
      // Invalid image bytes — skip logo rather than failing the PDF.
    }
  }
  setFont(doc, "serif", 14, seal);
  doc.text(wrapped(model.organizationName), MARGIN_X, doc.y, { width: CONTENT_WIDTH });
  if (brand?.contactLines?.length) {
    setFont(doc, "regular", 8, MUTED);
    doc.text(wrapped(brand.contactLines.join(" · ")), MARGIN_X, doc.y + 2, {
      width: CONTENT_WIDTH,
      lineGap: 1.5,
    });
  }
  doc.moveDown(0.8);
}

function drawSignatureBlock(
  doc: PDFKit.PDFDocument,
  leftTitle: string,
  leftLines: string[],
  rightTitle: string,
  rightLines: string[],
  seal: [number, number, number],
) {
  ensureSpace(doc, 96);
  const y = doc.y;
  const colWidth = CONTENT_WIDTH / 2 - 12;
  const rightX = MARGIN_X + CONTENT_WIDTH / 2 + 12;

  setFont(doc, "medium", 9, seal);
  doc.text(leftTitle, MARGIN_X, y, { width: colWidth });
  doc.text(rightTitle, rightX, y, { width: colWidth });

  const lineY = y + 48;
  doc.moveTo(MARGIN_X, lineY).lineTo(MARGIN_X + colWidth, lineY).strokeColor(LINE).lineWidth(0.7).stroke();
  doc.moveTo(rightX, lineY).lineTo(rightX + colWidth, lineY).strokeColor(LINE).lineWidth(0.7).stroke();

  setFont(doc, "regular", 9, INK);
  let leftY = lineY + 8;
  for (const line of leftLines.filter(Boolean)) {
    doc.text(wrapped(line), MARGIN_X, leftY, { width: colWidth });
    leftY = doc.y + 2;
  }
  let rightY = lineY + 8;
  for (const line of rightLines.filter(Boolean)) {
    doc.text(wrapped(line), rightX, rightY, { width: colWidth });
    rightY = doc.y + 2;
  }
  doc.x = MARGIN_X;
  doc.y = Math.max(leftY, rightY) + 8;
}

function drawQuotation(doc: PDFKit.PDFDocument, model: QuotationPdfModel, brand?: PdfBrandOptions) {
  const seal = hexToRgb(brand?.brandColor) ?? SEAL;
  doc.x = MARGIN_X;
  doc.y = CONTENT_TOP;
  drawLetterhead(doc, model, brand);

  setFont(doc, "serif", 20, INK);
  doc.text("QUOTATION", MARGIN_X, doc.y, { width: CONTENT_WIDTH });
  doc.moveDown(0.25);

  const dateLabel = model.issuedAt ? formatDate(model.issuedAt) : formatDate(model.generatedAt);
  setFont(doc, "medium", 11, seal);
  doc.text(wrapped(model.number), MARGIN_X, doc.y, { width: CONTENT_WIDTH / 2 });
  setFont(doc, "regular", 10, MUTED);
  doc.text(dateLabel, MARGIN_X + CONTENT_WIDTH / 2, doc.y - 14, {
    width: CONTENT_WIDTH / 2,
    align: "right",
  });
  doc.moveDown(0.7);

  setFont(doc, "medium", 8, MUTED);
  doc.text("TO", MARGIN_X, doc.y, { width: CONTENT_WIDTH });
  doc.moveDown(0.15);
  const toLines = [
    model.recipientTitle,
    model.clientName,
    model.clientCompany,
    model.clientEmail,
    model.clientAddress,
  ]
    .filter(Boolean)
    .join("\n");
  textBlock(doc, toLines || "—", { font: "medium", size: 11 });
  doc.moveDown(0.45);

  if (model.subject || model.title) {
    setFont(doc, "medium", 8, MUTED);
    doc.text("SUBJECT", MARGIN_X, doc.y, { width: CONTENT_WIDTH });
    doc.moveDown(0.15);
    textBlock(doc, model.subject || model.title, { font: "medium", size: 11 });
    doc.moveDown(0.35);
  }

  if (model.introBody) {
    textBlock(doc, model.introBody, { size: 10, color: INK, lineGap: 3 });
    doc.moveDown(0.45);
  }

  model.packages.forEach((pkg, index) => {
    ensureSpace(doc, 64);
    setFont(doc, "medium", 11, seal);
    doc.text(`${index + 1}. ${wrapped(pkg.title)}`, MARGIN_X, doc.y, { width: CONTENT_WIDTH });
    doc.moveDown(0.15);
    const qtyLine = `${pkg.quantity} × ${formatMoney(pkg.unitPriceCents, model.currency)} / ${pkg.unitLabel} = ${formatMoney(pkg.lineCents, model.currency)}`;
    textBlock(doc, qtyLine, { size: 10, color: INK });
    if (pkg.objective) {
      textBlock(doc, `Objective: ${pkg.objective}`, { size: 9, color: MUTED });
    }
    if (pkg.note) {
      textBlock(doc, pkg.note, { size: 9, color: MUTED });
    }
    doc.moveDown(0.3);
  });

  if (model.services.length > 0) {
    doc.moveDown(0.2);
    textBlock(doc, model.servicesTitle?.trim() || "Services included", {
      font: "medium",
      size: 11,
      color: seal,
    });
    if (model.servicesIntro) {
      textBlock(doc, model.servicesIntro, { size: 9, color: MUTED });
    }
    doc.moveDown(0.15);
    for (const service of model.services) {
      textBlock(doc, `• ${service.name}`, { font: "medium", size: 10 });
      if (service.description) {
        textBlock(doc, service.description, { size: 9, color: MUTED });
      }
    }
    doc.moveDown(0.35);
  }

  const summaryRows = [
    ["Packages subtotal", formatMoney(model.subtotalCents, model.currency)],
    ...(model.serviceChargeCents > 0
      ? [["Service charge", formatMoney(model.serviceChargeCents, model.currency)]]
      : []),
    ["Total", formatMoney(model.totalCents, model.currency)],
  ];
  drawTable(doc, ["Summary", "Amount"], summaryRows, [CONTENT_WIDTH * 0.7, CONTENT_WIDTH * 0.3], seal);

  if (model.validUntil) {
    doc.moveDown(0.35);
    textBlock(doc, `Valid until ${formatDate(model.validUntil)}`, { size: 9, color: MUTED });
  }

  if (model.terms.length > 0) {
    doc.moveDown(0.45);
    textBlock(doc, "Terms", { font: "medium", size: 11, color: seal });
    model.terms.forEach((term, index) => {
      textBlock(doc, `${index + 1}. ${term}`, { size: 9, color: MUTED });
    });
  }

  if (model.closingBody) {
    doc.moveDown(0.45);
    textBlock(doc, model.closingBody, { size: 10 });
  }

  doc.moveDown(0.8);
  drawSignatureBlock(
    doc,
    "Prepared by",
    [model.signatoryName ?? "", model.signatoryTitle ?? "", model.organizationName],
    "Accepted by",
    [model.clientName, model.clientCompany ?? "", "Signature / Date"],
    seal,
  );
}

export function renderQuotationPdf(model: QuotationPdfModel, brand?: PdfBrandOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: "LETTER",
      margin: 0,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: `Quotation ${model.number}`,
        Author: model.organizationName,
        Creator: "Vellum",
        Subject: `${model.number} · ${model.id}`,
        CreationDate: model.generatedAt,
        ModDate: model.generatedAt,
      },
    }) as PdfDoc;

    prepareFonts(doc);
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    attachPdfTexture(doc, brand?.textureBytes);
    drawQuotation(doc, model, brand);
    stampChrome(doc, model, brand);
    doc.end();
  });
}

export function quotationPdfDownloadName(number: string) {
  const base = number.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "quotation";
  return `${base}.pdf`;
}
