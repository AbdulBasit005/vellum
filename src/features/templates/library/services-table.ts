export type ServiceLine = {
  description: string;
  detail: string;
  quantity: string;
  rate: string;
  total: string;
};

const HEADERS = ["Service", "Description", "Quantity", "Rate", "Total"] as const;

function cell(value: string) {
  return value.replace(/\|/g, "/").replace(/\r?\n/g, " ").trim();
}

export function serializeServicesTable(rows: ServiceLine[]): string {
  const filled = rows.filter((row) => cell(row.description) || cell(row.detail));
  const lines = [
    `| ${HEADERS.join(" | ")} |`,
    `| --- | --- | ---: | ---: | ---: |`,
  ];
  if (filled.length === 0) {
    lines.push("| Professional services | As described in this agreement | 1 | — | — |");
    return lines.join("\n");
  }
  for (const row of filled) {
    lines.push(
      `| ${cell(row.description) || "—"} | ${cell(row.detail) || "—"} | ${cell(row.quantity) || "—"} | ${cell(row.rate) || "—"} | ${cell(row.total) || "—"} |`,
    );
  }
  return lines.join("\n");
}

export function emptyServiceLine(): ServiceLine {
  return { description: "", detail: "", quantity: "1", rate: "", total: "" };
}

export function parseServicesTable(markdown: string | undefined): ServiceLine[] {
  if (!markdown?.trim()) return [emptyServiceLine()];
  const rows: ServiceLine[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) continue;
    const cells = trimmed.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 5) continue;
    if (cells[0] === "Service" || cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    if (cells[0] === "Professional services" && cells[1]?.startsWith("As described")) continue;
    rows.push({
      description: cells[0] === "—" ? "" : (cells[0] ?? ""),
      detail: cells[1] === "—" ? "" : (cells[1] ?? ""),
      quantity: cells[2] === "—" ? "1" : (cells[2] ?? "1"),
      rate: cells[3] === "—" ? "" : (cells[3] ?? ""),
      total: cells[4] === "—" ? "" : (cells[4] ?? ""),
    });
  }
  return rows.length ? rows : [emptyServiceLine()];
}
