import "server-only";

import PDFDocument from "pdfkit";
import { attachPdfTexture } from "@/features/documents/pdf-texture";
import {
  CONTENT_TOP,
  CONTENT_WIDTH,
  MARGIN_X,
  drawDocumentTitle,
  drawHairlineTable,
  drawHeroAmount,
  drawHighlightedPanel,
  drawLabeledValue,
  drawPartyColumns,
  drawSectionText,
  drawTotalsBlock,
  moneyWithCurrency,
  prepareFonts,
  stampCommercialFooter,
  type PdfDoc,
} from "@/features/documents/commercial-doc-pdf";
import { bpsToPercentInput, milliToInput } from "@/features/invoices/money";
import type { InvoiceSnapshot } from "@/features/invoices/snapshot";
import type { PdfBrandOptions } from "@/features/organization/brand";
import { bankAccountsDisplayLines } from "@/lib/bank-payment";
import { formatDate, formatMoney } from "@/lib/format";

function drawInvoice(doc: PDFKit.PDFDocument, snapshot: InvoiceSnapshot, brand?: PdfBrandOptions) {
  doc.x = MARGIN_X;
  doc.y = CONTENT_TOP;
  drawDocumentTitle(doc, "Invoice", brand);
  doc.moveDown(0.35);

  const metaStartY = doc.y;
  drawLabeledValue(doc, "Invoice number", snapshot.number, { gap: 12 });
  drawLabeledValue(doc, "Date of issue", formatDate(snapshot.issuedAt), { gap: 12 });
  drawLabeledValue(doc, "Date due", snapshot.dueAt ? formatDate(snapshot.dueAt) : "—", { gap: 12 });
  if (snapshot.contractTitle) {
    drawLabeledValue(doc, "Contract", snapshot.contractTitle, { gap: 12 });
  }
  doc.y = Math.max(doc.y, metaStartY) + 6;

  const fromLines = [snapshot.organizationName, ...(brand?.contactLines ?? [])];
  const billToLines = [snapshot.clientName, snapshot.clientCompany, snapshot.clientEmail].filter(
    (line): line is string => Boolean(line),
  );
  drawPartyColumns(
    doc,
    { label: "From", lines: fromLines },
    { label: "Bill to", lines: billToLines },
  );

  const duePhrase = snapshot.dueAt
    ? `${moneyWithCurrency(snapshot.totalCents, snapshot.currency)} due ${formatDate(snapshot.dueAt)}`
    : `${moneyWithCurrency(snapshot.totalCents, snapshot.currency)} due`;
  drawHeroAmount(doc, duePhrase, brand);

  const lineRows = snapshot.lines.map((line) => [
    line.description,
    milliToInput(line.quantityMilli),
    formatMoney(line.unitPriceCents, snapshot.currency),
    formatMoney(line.lineCents, snapshot.currency),
  ]);
  drawHairlineTable(
    doc,
    ["Description", "Qty", "Unit price", "Amount"],
    lineRows,
    [CONTENT_WIDTH * 0.48, CONTENT_WIDTH * 0.1, CONTENT_WIDTH * 0.21, CONTENT_WIDTH * 0.21],
    { alignRightFrom: 1, gutter: 12 },
  );

  const taxLabel = snapshot.taxLabel?.trim() || `Tax (${bpsToPercentInput(snapshot.taxBps)}%)`;
  const totals: Array<{ label: string; value: string; emphasize?: boolean }> = [
    { label: "Subtotal", value: formatMoney(snapshot.subtotalCents, snapshot.currency) },
  ];
  if (snapshot.discountCents > 0) {
    totals.push({
      label: "Discount",
      value: `−${formatMoney(snapshot.discountCents, snapshot.currency)}`,
    });
  }
  if (snapshot.taxCents > 0 || snapshot.taxBps > 0) {
    totals.push({ label: taxLabel, value: formatMoney(snapshot.taxCents, snapshot.currency) });
  }
  totals.push({ label: "Total", value: formatMoney(snapshot.totalCents, snapshot.currency) });
  totals.push({
    label: "Amount due",
    value: moneyWithCurrency(snapshot.totalCents, snapshot.currency),
    emphasize: true,
  });
  drawTotalsBlock(doc, totals, brand);

  if (snapshot.paymentTerms) {
    doc.moveDown(0.35);
    drawSectionText(doc, "Payment terms", snapshot.paymentTerms, brand);
  }
  const bankLines = bankAccountsDisplayLines(snapshot.bankAccounts);
  if (bankLines.length > 0) {
    drawHighlightedPanel(doc, "Pay by bank transfer", bankLines, brand);
  }
  if (snapshot.notes) {
    doc.moveDown(0.2);
    drawSectionText(doc, "Notes", snapshot.notes, brand);
  }

  doc.moveDown(0.4);
  drawSectionText(
    doc,
    "Notice",
    "Tax rates are configured on this invoice. This document does not claim to satisfy every jurisdiction.",
    brand,
  );
}

export function renderInvoicePdf(snapshot: InvoiceSnapshot, brand?: PdfBrandOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: "LETTER",
      margin: 0,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: `Invoice ${snapshot.number}`,
        Author: snapshot.organizationName,
        Creator: "Vellum",
        Subject: `${snapshot.number} · ${snapshot.invoiceId}`,
        CreationDate: snapshot.generatedAt,
        ModDate: snapshot.generatedAt,
      },
    }) as PdfDoc;

    prepareFonts(doc);
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    attachPdfTexture(doc, brand?.textureBytes);
    drawInvoice(doc, snapshot, brand);
    stampCommercialFooter(
      doc,
      {
        organizationName: snapshot.organizationName,
        leftMeta: `${snapshot.number} · v${snapshot.version}`,
        docLabel: "Invoice",
      },
      brand,
    );
    doc.end();
  });
}

export function invoicePdfDownloadName(number: string) {
  const base = number.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "invoice";
  return `${base}.pdf`;
}
