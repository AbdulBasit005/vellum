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
import type { ContractDocumentModel, DocumentField } from "@/features/documents/snapshot";
import { hexToRgb, type PdfBrandOptions } from "@/features/organization/brand";

export type PdfEvidenceAppendix = {
  signerName: string;
  signerEmail: string;
  typedName: string;
  signingRequestId: string;
  contractId: string;
  issuedVersion: number;
  sourceDocumentSha256: string;
  consentText: string;
  signedAt: string;
  signatureRoles: string[];
};

export type PdfRenderOptions = {
  evidence?: PdfEvidenceAppendix;
  brand?: PdfBrandOptions;
};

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

function rule(doc: PDFKit.PDFDocument) {
  doc.moveTo(MARGIN_X, doc.y).lineTo(MARGIN_X + CONTENT_WIDTH, doc.y).strokeColor(LINE).lineWidth(0.6).stroke();
  doc.moveDown(0.45);
}

function textBlock(
  doc: PDFKit.PDFDocument,
  text: string,
  options: { font?: FontName; size?: number; color?: [number, number, number]; lineGap?: number } = {},
) {
  const font = options.font ?? "regular";
  const size = options.size ?? 10;
  const color = options.color ?? INK;
  const lineGap = options.lineGap ?? 2.5;
  const content = wrapped(text);
  setFont(doc, font, size, color);
  const height = doc.heightOfString(content, { width: CONTENT_WIDTH, lineGap });
  ensureSpace(doc, Math.min(height, 48));
  doc.text(content, MARGIN_X, doc.y, { width: CONTENT_WIDTH, lineGap, align: "left" });
}

function drawTable(doc: PDFKit.PDFDocument, headers: string[], rows: string[][]) {
  const colCount = Math.max(headers.length, ...rows.map((row) => row.length), 1);
  const colWidth = CONTENT_WIDTH / colCount;
  const pad = 6;

  const drawRow = (cells: string[], header: boolean) => {
    setFont(doc, header ? "medium" : "regular", 9, header ? SEAL : INK);
    const heights = cells.map((cell) =>
      doc.heightOfString(wrapped(cell || " "), {
        width: colWidth - pad * 2,
        lineGap: 1.5,
      }),
    );
    const rowHeight = Math.max(18, ...heights) + pad * 2;
    ensureSpace(doc, rowHeight + 2);
    const y = doc.y;
    if (header) {
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowHeight).fillColor(PAPER).fill();
    }
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowHeight).strokeColor(LINE).lineWidth(0.6).stroke();
    for (let i = 1; i < colCount; i += 1) {
      const x = MARGIN_X + colWidth * i;
      doc.moveTo(x, y).lineTo(x, y + rowHeight).strokeColor(LINE).lineWidth(0.6).stroke();
    }
    for (let i = 0; i < colCount; i += 1) {
      setFont(doc, header ? "medium" : "regular", 9, header ? SEAL : INK);
      doc.text(wrapped(cells[i] || ""), MARGIN_X + colWidth * i + pad, y + pad, {
        width: colWidth - pad * 2,
        lineGap: 1.5,
      });
    }
    doc.x = MARGIN_X;
    doc.y = y + rowHeight;
  };

  drawRow(
    Array.from({ length: colCount }, (_, i) => headers[i] ?? ""),
    true,
  );
  for (const row of rows) {
    drawRow(
      Array.from({ length: colCount }, (_, i) => row[i] ?? ""),
      false,
    );
  }
  doc.moveDown(0.6);
}

function drawParticulars(doc: PDFKit.PDFDocument, particulars: DocumentField[]) {
  if (particulars.length === 0) return;
  drawTable(
    doc,
    ["Particulars", ""],
    particulars.map((item) => [item.label, item.value]),
  );
}

function drawSignatures(doc: PDFKit.PDFDocument, signatures: ContractDocumentModel["signatures"]) {
  ensureSpace(doc, 96);
  textBlock(doc, "Signatures", { font: "serif", size: 13, color: SEAL, lineGap: 4 });
  doc.moveDown(0.2);

  const gap = 16;
  const boxWidth = (CONTENT_WIDTH - gap) / 2;
  const boxHeight = 72;
  let rowTop = doc.y;

  for (let i = 0; i < signatures.length; i += 1) {
    const col = i % 2;
    if (col === 0) {
      ensureSpace(doc, boxHeight + 28);
      rowTop = doc.y;
    }
    const x = MARGIN_X + col * (boxWidth + gap);
    const y = rowTop;
    doc.rect(x, y, boxWidth, boxHeight).strokeColor(LINE).lineWidth(0.7).stroke();
    doc
      .moveTo(x + 12, y + boxHeight - 22)
      .lineTo(x + boxWidth - 12, y + boxHeight - 22)
      .strokeColor(INK)
      .lineWidth(0.6)
      .stroke();
    setFont(doc, "medium", 8, MUTED);
    doc.text(wrapped(signatures[i].role), x + 12, y + 10, {
      width: boxWidth - 24,
      height: 14,
      ellipsis: true,
    });
    if (signatures[i].signedAtLabel) {
      setFont(doc, "serif", 12, INK);
      doc.text(wrapped(signatures[i].name), x + 12, y + 28, {
        width: boxWidth - 24,
        height: 18,
        ellipsis: true,
      });
      setFont(doc, "regular", 7, MUTED);
      doc.text(wrapped(`Signed ${signatures[i].signedAtLabel}`), x + 12, y + boxHeight - 18, {
        width: boxWidth - 24,
        height: 12,
        ellipsis: true,
      });
    } else {
      setFont(doc, "regular", 8, MUTED);
      doc.text(wrapped(signatures[i].name || "Sign here"), x + 12, y + boxHeight - 18, {
        width: boxWidth - 24,
        height: 12,
        ellipsis: true,
      });
    }
    doc.x = MARGIN_X;
    doc.y = col === 1 || i === signatures.length - 1 ? y + boxHeight + 14 : rowTop;
  }
}

function stampChrome(doc: PdfDoc, model: ContractDocumentModel, brand?: PdfBrandOptions) {
  const seal = hexToRgb(brand?.brandColor) ?? SEAL;
  const range = doc.bufferedPageRange();
  const disclaimer = brand
    ? "Business drafting starting point. Not legal advice. Not written for a specific jurisdiction."
    : null;
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    setFont(doc, "medium", 8, seal);
    doc.text(wrapped(model.organizationName), MARGIN_X, 32, {
      width: CONTENT_WIDTH / 2,
      height: 12,
      ellipsis: true,
    });
    setFont(doc, "regular", 8, MUTED);
    doc.text("Confidential", MARGIN_X + CONTENT_WIDTH / 2, 32, {
      width: CONTENT_WIDTH / 2,
      align: "right",
      height: 12,
    });
    doc
      .moveTo(MARGIN_X, 48)
      .lineTo(MARGIN_X + CONTENT_WIDTH, 48)
      .strokeColor(seal)
      .lineWidth(1.1)
      .stroke();

    const pageLabel = `Page ${i + 1} of ${range.count}`;
    const meta = [
      model.contractId,
      `v${model.version}`,
      model.templateVersionLabel,
      model.generatedAtLabel,
    ]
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
    doc.text(pageLabel, MARGIN_X, PAGE_HEIGHT - 36, { width: CONTENT_WIDTH, align: "right", height: 12 });
    if (disclaimer) {
      setFont(doc, "regular", 6.5, MUTED);
      doc.text(wrapped(disclaimer), MARGIN_X, PAGE_HEIGHT - 24, {
        width: CONTENT_WIDTH,
        height: 10,
        ellipsis: true,
      });
    }
  }
}

function drawLetterhead(doc: PDFKit.PDFDocument, model: ContractDocumentModel, brand?: PdfBrandOptions) {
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
  rule(doc);
}

function drawDocument(doc: PDFKit.PDFDocument, model: ContractDocumentModel, brand?: PdfBrandOptions) {
  doc.x = MARGIN_X;
  doc.y = CONTENT_TOP;
  drawLetterhead(doc, model, brand);

  const seal = hexToRgb(brand?.brandColor) ?? SEAL;
  setFont(doc, "serif", 20, INK);
  doc.text(wrapped(model.title), MARGIN_X, doc.y, { width: CONTENT_WIDTH, lineGap: 3 });
  doc.moveDown(0.25);
  setFont(doc, "regular", 9, MUTED);
  doc.text(
    [model.versionLabel, model.templateVersionLabel, `Captured ${model.generatedAtLabel}`].filter(Boolean).join(" · "),
    MARGIN_X,
    doc.y,
    { width: CONTENT_WIDTH },
  );
  doc.moveDown(0.6);
  rule(doc);

  const labelY = doc.y;
  setFont(doc, "medium", 8, MUTED);
  doc.text("Provider", MARGIN_X, labelY, { width: CONTENT_WIDTH / 2 - 8 });
  doc.text("Client", MARGIN_X + CONTENT_WIDTH / 2, labelY, { width: CONTENT_WIDTH / 2 });
  const partyY = labelY + 12;
  const clientLines = [model.clientName, model.clientCompany].filter(Boolean).join("\n");
  setFont(doc, "medium", 11, INK);
  const providerHeight = doc.heightOfString(wrapped(model.organizationName), { width: CONTENT_WIDTH / 2 - 8 });
  const clientHeight = doc.heightOfString(wrapped(clientLines), { width: CONTENT_WIDTH / 2 });
  ensureSpace(doc, Math.max(providerHeight, clientHeight) + 8);
  doc.text(wrapped(model.organizationName), MARGIN_X, partyY, { width: CONTENT_WIDTH / 2 - 8 });
  doc.text(wrapped(clientLines), MARGIN_X + CONTENT_WIDTH / 2, partyY, { width: CONTENT_WIDTH / 2 });
  doc.x = MARGIN_X;
  doc.y = partyY + Math.max(providerHeight, clientHeight) + 10;

  if (model.description) {
    textBlock(doc, model.description, { size: 10, color: MUTED });
    doc.moveDown(0.4);
  }

  drawParticulars(doc, model.particulars);

  let headingNumber = 0;
  for (const block of model.blocks) {
    if (block.type === "heading") {
      headingNumber += 1;
      ensureSpace(doc, 36);
      doc.moveDown(0.25);
      const heading = brand ? `${headingNumber}. ${block.text}` : block.text;
      textBlock(doc, heading, { font: "serif", size: 12.5, color: seal, lineGap: 3 });
      continue;
    }
    if (block.type === "paragraph") {
      textBlock(doc, block.text, { size: 10, lineGap: 3.2 });
      doc.moveDown(0.35);
      continue;
    }
    if (block.type === "table") {
      doc.moveDown(0.15);
      drawTable(doc, block.headers, block.rows);
    }
  }

  doc.moveDown(0.6);
  drawSignatures(doc, model.signatures);
}

function drawEvidenceAppendix(doc: PDFKit.PDFDocument, evidence: PdfEvidenceAppendix) {
  doc.addPage();
  doc.x = MARGIN_X;
  doc.y = CONTENT_TOP;
  textBlock(doc, "Signature evidence", { font: "serif", size: 13, color: SEAL, lineGap: 4 });
  doc.moveDown(0.2);
  textBlock(doc, "This page records technical evidence for the signature on the issued snapshot. It is not a claim that the signature is legally binding in every jurisdiction.", {
    size: 9,
    color: MUTED,
  });
  doc.moveDown(0.4);
  drawTable(doc, ["Item", "Value"], [
    ["Signer", evidence.signerName],
    ["Email", evidence.signerEmail],
    ["Typed name", evidence.typedName],
    ["Method", "Typed name"],
    ["Signing request", evidence.signingRequestId],
    ["Contract", evidence.contractId],
    ["Issued version", `v${evidence.issuedVersion}`],
    ["Signed at (UTC)", evidence.signedAt],
    ["Roles signed", evidence.signatureRoles.join(", ")],
    ["Source document SHA-256", evidence.sourceDocumentSha256],
  ]);
  doc.moveDown(0.3);
  textBlock(doc, "Consent", { font: "medium", size: 10, color: SEAL });
  textBlock(doc, evidence.consentText, { size: 9, lineGap: 2.5 });
}

export function renderContractPdf(model: ContractDocumentModel, options: PdfRenderOptions = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: "LETTER",
      margin: 0,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: model.title,
        Author: model.organizationName,
        Creator: "Vellum",
        Subject: `${model.versionLabel} · ${model.contractId}`,
        CreationDate: model.generatedAt,
        ModDate: model.generatedAt,
      },
    }) as PdfDoc;

    prepareFonts(doc);
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    attachPdfTexture(doc, options.brand?.textureBytes);
    drawDocument(doc, model, options.brand);
    if (options.evidence) {
      drawEvidenceAppendix(doc, options.evidence);
    }
    stampChrome(doc, model, options.brand);
    doc.end();
  });
}
