export type DocumentBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "signature"; label: string };

const SIGNATURE_RE = /^\[(?:signature|sign)(?::\s*(.+))?\]$/i;

function parsePipeRow(line: string) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || trimmed.length < 3 || !trimmed.endsWith("|")) {
    return null;
  }
  return trimmed
    .slice(1, -1)
    .split("|")
    .map((cell) => stripInlineMarkdown(cell.trim()));
}

function isDivider(cells: string[]) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell) || cell === "");
}

export function stripInlineMarkdown(text: string) {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|[^\w*])\*([^*\n]+)\*(?!\*)/g, "$1$2")
    .replace(/^#{1,6}\s+/, "")
    .trim();
}

function isHeadingChunk(text: string) {
  const trimmed = stripInlineMarkdown(text);
  if (!trimmed || trimmed.includes("\n")) return false;
  if (trimmed.length > 80) return false;
  if (/[.?!]$/.test(trimmed)) return false;
  if (/^#{1,3}\s+\S/.test(text.trim())) return true;
  if (/[:|]/.test(trimmed)) return false;
  if (/^\{\{/.test(trimmed) || /^\[signature/i.test(trimmed)) return false;
  return /^[A-Z][\w'&/-]*(?: [\w'&/-]+)*$/.test(trimmed) && trimmed.split(/\s+/).length <= 8;
}

function headingText(text: string) {
  return stripInlineMarkdown(text.replace(/^#{1,6}\s+/, ""));
}

export function parseDocumentBlocks(body: string): DocumentBlock[] {
  const chunks = body.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const blocks: DocumentBlock[] = [];

  for (const rawChunk of chunks) {
    const chunk = rawChunk.trim();
    if (!chunk) continue;

    const signature = chunk.match(SIGNATURE_RE);
    if (signature) {
      blocks.push({ type: "signature", label: signature[1]?.trim() || "Signature" });
      continue;
    }

    const lines = chunk.split("\n");
    const tableRows = lines.map(parsePipeRow);
    if (tableRows.length >= 2 && tableRows.every(Boolean)) {
      const rows = tableRows as string[][];
      const hasDivider = rows.length >= 2 && isDivider(rows[1]);
      const headers = rows[0];
      const data = hasDivider ? rows.slice(2) : rows.slice(1);
      if (headers.some(Boolean) && data.length > 0) {
        blocks.push({ type: "table", headers, rows: data });
        continue;
      }
    }

    if (lines.length >= 2 && isHeadingChunk(lines[0])) {
      blocks.push({ type: "heading", text: headingText(lines[0]) });
      const rest = stripInlineMarkdown(lines.slice(1).join("\n"));
      if (rest) blocks.push({ type: "paragraph", text: rest });
      continue;
    }

    if (/^#{1,3}\s+\S/.test(chunk) && !chunk.includes("\n")) {
      blocks.push({ type: "heading", text: headingText(chunk) });
      continue;
    }

    if (isHeadingChunk(chunk) && blocks.length > 0) {
      blocks.push({ type: "heading", text: headingText(chunk) });
      continue;
    }

    blocks.push({ type: "paragraph", text: stripInlineMarkdown(chunk) });
  }

  return blocks;
}

export function breakLongTokens(text: string, every = 32) {
  return text.replace(/\S{33,}/g, (token) => token.replace(new RegExp(`(.{${every}})`, "g"), "$1\u200b"));
}
