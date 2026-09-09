import { describe, expect, it } from "vitest";
import { parseDocumentBlocks } from "@/features/documents/blocks";

describe("parseDocumentBlocks", () => {
  it("keeps preamble paragraphs and treats clause titles as headings", () => {
    const blocks = parseDocumentBlocks(
      "Payment is due within 30 days.\n\nConfidentiality\nEach party shall keep information secret.",
    );
    expect(blocks[0]).toEqual({ type: "paragraph", text: "Payment is due within 30 days." });
    expect(blocks[1]).toEqual({ type: "heading", text: "Confidentiality" });
    expect(blocks[2]).toEqual({
      type: "paragraph",
      text: "Each party shall keep information secret.",
    });
  });

  it("parses markdown tables and signature placeholders", async () => {
    const blocks = parseDocumentBlocks(
      [
        "| Item | Amount |",
        "| --- | --- |",
        "| Retainer | $1,500.00 |",
        "",
        "[signature: Authorized signatory]",
      ].join("\n"),
    );
    expect(blocks[0]).toEqual({
      type: "table",
      headers: ["Item", "Amount"],
      rows: [["Retainer", "$1,500.00"]],
    });
    expect(blocks[1]).toEqual({ type: "signature", label: "Authorized signatory" });
  });

  it("strips markdown markers and does not number signer lines as headings", () => {
    const blocks = parseDocumentBlocks(
      [
        "## Parties",
        "**Provider:** Northwind",
        "Provider signer: {{company.name}}, Authorized representative",
        "Confidentiality",
        "Each party shall keep information secret.",
      ].join("\n\n"),
    );
    expect(blocks).toEqual([
      { type: "heading", text: "Parties" },
      { type: "paragraph", text: "Provider: Northwind" },
      { type: "paragraph", text: "Provider signer: {{company.name}}, Authorized representative" },
      { type: "heading", text: "Confidentiality" },
      { type: "paragraph", text: "Each party shall keep information secret." },
    ]);
  });
});
