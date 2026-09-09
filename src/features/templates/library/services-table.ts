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
