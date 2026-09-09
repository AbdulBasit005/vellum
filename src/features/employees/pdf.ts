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
import type { SalarySlipSnapshot } from "@/features/employees/snapshot";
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
  if (remaining(doc) < needed) doc.addPage();
}

function textBlock(
  doc: PDFKit.PDFDocument,
  text: string,
  options: { font?: FontName; size?: number; color?: [number, number, number]; gap?: number } = {},
) {
  const font = options.font ?? "regular";
  const size = options.size ?? 10;
  const color = options.color ?? INK;
  setFont(doc, font, size, color);
  const height = doc.heightOfString(wrapped(text), { width: CONTENT_WIDTH, lineGap: 1.5 });
  ensureSpace(doc, height + (options.gap ?? 4));
  doc.text(wrapped(text), MARGIN_X, doc.y, { width: CONTENT_WIDTH, lineGap: 1.5 });
  doc.moveDown(options.gap ?? 0.35);
}

function drawTable(
  doc: PDFKit.PDFDocument,
  headers: string[],
  rows: string[][],
  widths: number[],
  seal: [number, number, number],
) {
  const pad = 6;
  const drawRow = (cells: string[], header = false) => {
    let rowHeight = 0;
    for (let i = 0; i < cells.length; i += 1) {
      setFont(doc, header ? "medium" : "regular", 9);
      const h = doc.heightOfString(wrapped(cells[i] || ""), {
        width: widths[i] - pad * 2,
        lineGap: 1.5,
      });
      rowHeight = Math.max(rowHeight, h + pad * 2);
    }
    ensureSpace(doc, rowHeight + 2);
    const y = doc.y;
    let x = MARGIN_X;
    if (header) {
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowHeight).fillColor([250 / 255, 247 / 255, 240 / 255]).fill();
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

function stampChrome(doc: PdfDoc, snapshot: SalarySlipSnapshot, brand?: PdfBrandOptions) {
  const seal = hexToRgb(brand?.brandColor) ?? SEAL;
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    setFont(doc, "medium", 8, seal);
    doc.text(wrapped(snapshot.organizationName), MARGIN_X, 32, {
      width: CONTENT_WIDTH / 2,
      height: 12,
      ellipsis: true,
    });
    setFont(doc, "regular", 8, MUTED);
    doc.text("Salary slip", MARGIN_X + CONTENT_WIDTH / 2, 32, {
      width: CONTENT_WIDTH / 2,
      align: "right",
      height: 12,
    });
    doc.moveTo(MARGIN_X, 48).lineTo(MARGIN_X + CONTENT_WIDTH, 48).strokeColor(seal).lineWidth(1.1).stroke();
    const meta = [
      snapshot.number,
      `${formatDate(snapshot.periodStart)} – ${formatDate(snapshot.periodEnd)}`,
    ].join(" · ");
    doc.moveTo(MARGIN_X, PAGE_HEIGHT - 42).lineTo(MARGIN_X + CONTENT_WIDTH, PAGE_HEIGHT - 42).strokeColor(LINE).lineWidth(0.6).stroke();
    setFont(doc, "regular", 7.5, MUTED);
    doc.text(wrapped(meta), MARGIN_X, PAGE_HEIGHT - 36, { width: CONTENT_WIDTH * 0.7, height: 12, ellipsis: true });
    doc.text(`Page ${i + 1} of ${range.count}`, MARGIN_X, PAGE_HEIGHT - 36, {
      width: CONTENT_WIDTH,
      align: "right",
      height: 12,
    });
  }
}

function drawLetterhead(doc: PDFKit.PDFDocument, snapshot: SalarySlipSnapshot, brand?: PdfBrandOptions) {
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
  doc.text(wrapped(snapshot.organizationName), MARGIN_X, doc.y, { width: CONTENT_WIDTH });
  if (brand?.contactLines?.length) {
    setFont(doc, "regular", 8, MUTED);
    doc.text(wrapped(brand.contactLines.join(" · ")), MARGIN_X, doc.y + 2, {
      width: CONTENT_WIDTH,
      lineGap: 1.5,
    });
  }
  doc.moveDown(0.8);
}

function drawSlip(doc: PDFKit.PDFDocument, snapshot: SalarySlipSnapshot, brand?: PdfBrandOptions) {
  const seal = hexToRgb(brand?.brandColor) ?? SEAL;
  doc.x = MARGIN_X;
  doc.y = CONTENT_TOP;
  drawLetterhead(doc, snapshot, brand);
  setFont(doc, "serif", 20, INK);
  doc.text("Salary slip", MARGIN_X, doc.y, { width: CONTENT_WIDTH });
  doc.moveDown(0.2);
  setFont(doc, "medium", 12, seal);
  doc.text(wrapped(snapshot.number), MARGIN_X, doc.y, { width: CONTENT_WIDTH });
  doc.moveDown(0.6);

  const employeeLines = [snapshot.employeeName, snapshot.employeeTitle, snapshot.employeeEmail]
    .filter(Boolean)
    .join("\n");
  setFont(doc, "medium", 8, MUTED);
  const labelY = doc.y;
  doc.text("Employer", MARGIN_X, labelY, { width: CONTENT_WIDTH / 2 - 8 });
  doc.text("Employee", MARGIN_X + CONTENT_WIDTH / 2, labelY, { width: CONTENT_WIDTH / 2 });
  const partyY = labelY + 12;
  setFont(doc, "medium", 11, INK);
  const fromLines = [snapshot.organizationName, ...(brand?.contactLines ?? [])].join("\n");
  const leftH = doc.heightOfString(wrapped(fromLines), { width: CONTENT_WIDTH / 2 - 8 });
  const rightH = doc.heightOfString(wrapped(employeeLines), { width: CONTENT_WIDTH / 2 });
  ensureSpace(doc, Math.max(leftH, rightH) + 8);
  doc.text(wrapped(fromLines), MARGIN_X, partyY, { width: CONTENT_WIDTH / 2 - 8 });
  doc.text(wrapped(employeeLines), MARGIN_X + CONTENT_WIDTH / 2, partyY, { width: CONTENT_WIDTH / 2 });
  doc.x = MARGIN_X;
  doc.y = partyY + Math.max(leftH, rightH) + 12;

  drawTable(
    doc,
    ["Particulars", ""],
    [
      ["Pay period", `${formatDate(snapshot.periodStart)} – ${formatDate(snapshot.periodEnd)}`],
      ["Issued", formatDate(snapshot.issuedAt)],
      ["Currency", snapshot.currency],
    ],
    [CONTENT_WIDTH * 0.34, CONTENT_WIDTH * 0.66],
    seal,
  );
  doc.moveDown(0.5);

  drawTable(
    doc,
    ["Earnings / deductions", "Amount"],
    [
      ["Basic pay", formatMoney(snapshot.basicCents, snapshot.currency)],
      ...snapshot.lines.map((line) => [
        `${line.kind === "commission" ? "Commission" : line.kind === "deduction" ? "Deduction" : "Earning"}: ${line.label}`,
        formatMoney(line.amountCents, snapshot.currency),
      ]),
      ["Allowances (total)", formatMoney(snapshot.allowancesCents, snapshot.currency)],
      ["Gross", formatMoney(snapshot.grossCents, snapshot.currency)],
      ["Deductions (total)", formatMoney(snapshot.deductionsCents, snapshot.currency)],
      ["Net pay", formatMoney(snapshot.netCents, snapshot.currency)],
    ],
    [CONTENT_WIDTH * 0.7, CONTENT_WIDTH * 0.3],
    seal,
  );

  if (snapshot.notes) {
    doc.moveDown(0.5);
    textBlock(doc, "Notes", { font: "medium", size: 10, color: seal });
    textBlock(doc, snapshot.notes, { size: 9, color: MUTED });
  }

  doc.moveDown(0.5);
  textBlock(
    doc,
    "This salary slip is an organization record. It is not a bank transfer, tax filing, or payroll-provider remittance.",
    { size: 8, color: MUTED },
  );
}

export function renderSalarySlipPdf(snapshot: SalarySlipSnapshot, brand?: PdfBrandOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: "LETTER",
      margin: 0,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: `Salary slip ${snapshot.number}`,
        Author: snapshot.organizationName,
        Creator: "Vellum",
        Subject: `${snapshot.number} · ${snapshot.employeeName}`,
        CreationDate: snapshot.issuedAt,
        ModDate: snapshot.issuedAt,
      },
    }) as PdfDoc;

    prepareFonts(doc);
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    attachPdfTexture(doc, brand?.textureBytes);
    drawSlip(doc, snapshot, brand);
    stampChrome(doc, snapshot, brand);
    doc.end();
  });
}

export function salarySlipDownloadName(number: string) {
  const base = number.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "salary-slip";
  return `${base}.pdf`;
}
