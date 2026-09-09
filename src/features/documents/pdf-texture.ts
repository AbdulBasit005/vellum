import "server-only";

export const PDF_PAGE_WIDTH = 612;
export const PDF_PAGE_HEIGHT = 792;

/**
 * Paint a full-page texture under document content. Call once after the
 * first page exists and before drawing. `pageAdded` covers later pages.
 * Invalid image bytes are skipped so a bad upload cannot fail a PDF.
 */
export function attachPdfTexture(doc: PDFKit.PDFDocument, textureBytes?: Buffer | null) {
  if (!textureBytes?.length) return;

  const paint = () => {
    try {
      doc.save();
      doc.opacity(0.18);
      doc.image(textureBytes, 0, 0, { width: PDF_PAGE_WIDTH, height: PDF_PAGE_HEIGHT });
      doc.restore();
    } catch {
      // Invalid image bytes — skip texture rather than failing the PDF.
    }
  };

  paint();
  doc.on("pageAdded", paint);
}
