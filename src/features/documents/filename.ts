import { slugify } from "@/lib/slug";

export function pdfDownloadName(title: string, version: number) {
  const base = slugify(title).slice(0, 60) || "contract";
  return `${base}-v${version}.pdf`;
}

export function signedPdfDownloadName(title: string, version: number) {
  const base = slugify(title).slice(0, 60) || "contract";
  return `${base}-v${version}-signed.pdf`;
}

export function safeContentDisposition(filename: string, download: boolean) {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replaceAll('"', "");
  const type = download ? "attachment" : "inline";
  return `${type}; filename="${ascii}"`;
}
