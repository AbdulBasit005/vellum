import { formatDate, formatMoney } from "@/lib/format";
import { parseDocumentBlocks, type DocumentBlock } from "@/features/documents/blocks";

export type ContractVersionSnapshot = {
  contractId: string;
  version: number;
  title: string;
  description: string | null;
  body: string;
  valueCents: number | null;
  currency: string;
  startDate: Date | null;
  endDate: Date | null;
  paymentTerms: string | null;
  clientName: string;
  clientCompany: string | null;
  organizationName: string;
  templateVersion: number | null;
  generatedAt: Date;
  isImmutable: boolean;
};

export type DocumentField = { label: string; value: string };

export type ContractDocumentModel = {
  title: string;
  description: string | null;
  contractId: string;
  version: number;
  versionLabel: string;
  templateVersionLabel: string | null;
  generatedAt: Date;
  generatedAtLabel: string;
  organizationName: string;
  clientName: string;
  clientCompany: string | null;
  particulars: DocumentField[];
  blocks: DocumentBlock[];
  signatures: Array<{ role: string; name: string; signedAtLabel?: string }>;
};

export type PdfSignatureMark = { role: string; name: string; signedAtLabel: string };

export function applySignatureMarks(
  model: ContractDocumentModel,
  marks: PdfSignatureMark[],
): ContractDocumentModel {
  if (marks.length === 0) return model;
  return {
    ...model,
    signatures: model.signatures.map((slot) => {
      const mark = marks.find((item) => item.role === slot.role);
      return mark ? { role: slot.role, name: mark.name, signedAtLabel: mark.signedAtLabel } : slot;
    }),
  };
}

function field(label: string, value: string | null | undefined): DocumentField | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return { label, value: trimmed };
}

export function snapshotFromVersion(row: {
  contractId: string;
  version: number;
  title: string;
  description: string | null;
  body: string;
  valueCents: number | null;
  currency: string;
  startDate: Date | null;
  endDate: Date | null;
  paymentTerms: string | null;
  clientName: string;
  clientCompany: string | null;
  organizationName: string;
  templateVersion: number | null;
  generatedAt: Date;
  isImmutable: boolean;
}): ContractVersionSnapshot {
  return {
    contractId: row.contractId,
    version: row.version,
    title: row.title,
    description: row.description,
    body: row.body,
    valueCents: row.valueCents,
    currency: row.currency,
    startDate: row.startDate,
    endDate: row.endDate,
    paymentTerms: row.paymentTerms,
    clientName: row.clientName,
    clientCompany: row.clientCompany,
    organizationName: row.organizationName,
    templateVersion: row.templateVersion,
    generatedAt: row.generatedAt,
    isImmutable: row.isImmutable,
  };
}

export function documentModelFromSnapshot(snapshot: ContractVersionSnapshot): ContractDocumentModel {
  const particulars = [
    field("Value", snapshot.valueCents != null ? formatMoney(snapshot.valueCents, snapshot.currency) : null),
    field("Currency", snapshot.valueCents != null ? snapshot.currency : null),
    field("Start date", snapshot.startDate ? formatDate(snapshot.startDate) : null),
    field("End date", snapshot.endDate ? formatDate(snapshot.endDate) : null),
    field("Payment terms", snapshot.paymentTerms),
    field(
      "Template version",
      snapshot.templateVersion != null ? `Published snapshot v${snapshot.templateVersion}` : null,
    ),
  ].filter((item): item is DocumentField => item !== null);

  const blocks = parseDocumentBlocks(snapshot.body);
  const bodySignatures = blocks.filter((block) => block.type === "signature");

  return {
    title: snapshot.title,
    description: snapshot.description?.trim() || null,
    contractId: snapshot.contractId,
    version: snapshot.version,
    versionLabel: `Contract version ${snapshot.version}`,
    templateVersionLabel:
      snapshot.templateVersion != null ? `Template snapshot v${snapshot.templateVersion}` : null,
    generatedAt: snapshot.generatedAt,
    generatedAtLabel: formatDate(snapshot.generatedAt),
    organizationName: snapshot.organizationName,
    clientName: snapshot.clientName,
    clientCompany: snapshot.clientCompany,
    particulars,
    blocks,
    signatures:
      bodySignatures.length > 0
        ? bodySignatures.map((block) => ({
            role: block.type === "signature" ? block.label : "Signature",
            name: "",
          }))
        : [
            { role: "Provider", name: snapshot.organizationName },
            { role: "Client", name: snapshot.clientName },
          ],
  };
}

export function documentPlainText(model: ContractDocumentModel) {
  const lines = [
    model.title,
    model.organizationName,
    model.clientName,
    model.clientCompany,
    model.description,
    ...model.particulars.map((item) => `${item.label}: ${item.value}`),
    ...model.blocks.flatMap((block) => {
      if (block.type === "paragraph" || block.type === "heading") return [block.text];
      if (block.type === "signature") return [block.label];
      return [block.headers.join(" "), ...block.rows.map((row) => row.join(" "))];
    }),
    model.contractId,
    model.versionLabel,
    model.templateVersionLabel,
  ];
  return lines.filter(Boolean).join("\n");
}
