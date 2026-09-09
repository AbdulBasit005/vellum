export function unescapePdfString(value: string) {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\([()\\])/g, "$1")
    .replace(/\\(\d{1,3})/g, (_, oct: string) => String.fromCharCode(Number.parseInt(oct, 8)));
}

export function extractPdfText(buffer: Buffer) {
  const raw = buffer.toString("latin1");
  const parts: string[] = [];

  for (const match of raw.matchAll(/\((?:\\.|[^\\)])*\)/g)) {
    const inner = unescapePdfString(match[0].slice(1, -1));
    if (inner.trim()) parts.push(inner);
  }

  for (const match of raw.matchAll(/<([0-9A-Fa-f]{4,})>/g)) {
    const hex = match[1];
    if (hex.length % 4 !== 0) continue;
    let out = "";
    for (let i = 0; i < hex.length; i += 4) {
      const code = Number.parseInt(hex.slice(i, i + 4), 16);
      if (code && code !== 0xfeff) out += String.fromCharCode(code);
    }
    if (out.trim()) parts.push(out);
  }

  return parts.join(" ");
}

export function pdfPageCount(buffer: Buffer) {
  const matches = buffer.toString("latin1").match(/\/Type\s*\/Page(?!s)\b/g);
  return matches?.length ?? 0;
}

export function bufferContainsAscii(buffer: Buffer, value: string) {
  return buffer.toString("latin1").includes(value) || extractPdfText(buffer).includes(value);
}
