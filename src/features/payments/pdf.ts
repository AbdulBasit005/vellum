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
  drawLabeledValue,
  drawPartyColumns,
  drawSectionText,
  drawTotalsBlock,
  moneyWithCurrency,
  prepareFonts,
  stampCommercialFooter,
  type PdfDoc,
} from "@/features/documents/commercial-doc-pdf";
import type { PdfBrandOptions } from "@/features/organization/brand";
import type { PaymentReceiptSnapshot } from "@/features/payments/snapshot";
import { paymentMethodLabel, paymentStatusLabel } from "@/features/payments/status";
import { formatDate, formatMoney } from "@/lib/format";

function drawReceipt(
  doc: PDFKit.PDFDocument,
  snapshot: PaymentReceiptSnapshot,
  brand?: PdfBrandOptions,
) {
  doc.x = MARGIN_X;
  doc.y = CONTENT_TOP;
  drawDocumentTitle(doc, "Receipt", brand);
  doc.moveDown(0.35);

  drawLabeledValue(doc, "Receipt number", snapshot.number, { gap: 12 });
  drawLabeledValue(doc, "Date paid", formatDate(snapshot.receivedAt), { gap: 12 });
  drawLabeledValue(doc, "Payment method", paymentMethodLabel(snapshot.method), { gap: 12 });
  drawLabeledValue(doc, "Status", paymentStatusLabel(snapshot.status), { gap: 12 });
  doc.moveDown(0.15);

  const fromLines = [snapshot.organizationName, ...(brand?.contactLines ?? [])];
  const billToLines = [snapshot.clientName, snapshot.clientCompany].filter(
    (line): line is string => Boolean(line),
  );
  drawPartyColumns(
    doc,
    { label: "From", lines: fromLines },
    { label: "Bill to", lines: billToLines },
  );

  const paidPhrase =
    snapshot.status === "REVERSED"
      ? `${moneyWithCurrency(snapshot.amountCents, snapshot.currency)} reversed`
      : `${moneyWithCurrency(snapshot.amountCents, snapshot.currency)} paid ${formatDate(snapshot.receivedAt)}`;
  drawHeroAmount(doc, paidPhrase, brand);

  drawHairlineTable(
    doc,
    ["Description", "Details"],
    [
      ["Invoice", snapshot.invoiceNumber],
      ["Invoice snapshot", `v${snapshot.invoiceVersion}`],
      ["Recorded by", snapshot.recordedByName],
      ["External reference", snapshot.reference ?? "—"],
    ],
    [CONTENT_WIDTH * 0.34, CONTENT_WIDTH * 0.66],
    { alignRightFrom: 99 },
  );

  drawTotalsBlock(
    doc,
    [
      {
        label: "Amount paid",
        value: formatMoney(snapshot.amountCents, snapshot.currency),
      },
      {
        label: "Invoice total",
        value: formatMoney(snapshot.invoiceTotalCents, snapshot.currency),
      },
      {
        label: "Balance after payment",
        value: moneyWithCurrency(snapshot.balanceAfterCents, snapshot.currency),
        emphasize: true,
      },
    ],
    brand,
  );

  if (snapshot.notes) {
    doc.moveDown(0.25);
    drawSectionText(doc, "Notes", snapshot.notes, brand);
  }
  if (snapshot.status === "REVERSED") {
    doc.moveDown(0.2);
    drawSectionText(
      doc,
      "Reversal",
      [
        snapshot.reversedAt ? `Reversed ${formatDate(snapshot.reversedAt)}.` : "This payment was reversed.",
        snapshot.reversalReason ?? "",
      ]
        .filter(Boolean)
        .join(" "),
      brand,
    );
  }

  doc.moveDown(0.35);
  drawSectionText(
    doc,
    "Notice",
    "This receipt records a payment entered by the organization. It is not a bank, card, or gateway settlement.",
    brand,
  );
}

export function renderPaymentReceiptPdf(
  snapshot: PaymentReceiptSnapshot,
  brand?: PdfBrandOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({
      size: "LETTER",
      margin: 0,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: `Receipt ${snapshot.number}`,
        Author: snapshot.organizationName,
        Creator: "Vellum",
        Subject: `${snapshot.number} · ${snapshot.invoiceNumber}`,
        CreationDate: snapshot.createdAt,
        ModDate: snapshot.createdAt,
      },
    }) as PdfDoc;

    prepareFonts(doc);
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    attachPdfTexture(doc, brand?.textureBytes);
    drawReceipt(doc, snapshot, brand);
    stampCommercialFooter(
      doc,
      {
        organizationName: snapshot.organizationName,
        leftMeta: snapshot.number,
        docLabel: "Receipt",
      },
      brand,
    );
    doc.end();
  });
}

export function paymentReceiptDownloadName(number: string) {
  const base = number.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "receipt";
  return `${base}.pdf`;
}
