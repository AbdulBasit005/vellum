import { z } from "zod";

export type SignatureEvidence = {
  signingRequestId: string;
  contractId: string;
  contractVersionId: string;
  issuedVersion: number;
  signerName: string;
  signerEmail: string;
  typedName: string;
  method: "TYPED_NAME";
  consentText: string;
  consentedAt: string;
  signedAt: string;
  sourceDocumentSha256: string;
  signedDocumentSha256: string;
  signatureRoles: string[];
  ipAddress: string | null;
  userAgent: string | null;
};

export type PdfEvidenceAppendix = Omit<SignatureEvidence, "signedDocumentSha256" | "ipAddress" | "userAgent">;

export const signatureEvidenceSchema = z.object({
  signingRequestId: z.string().min(1),
  contractId: z.string().min(1),
  contractVersionId: z.string().min(1),
  issuedVersion: z.number().int().positive(),
  signerName: z.string().min(1),
  signerEmail: z.string().min(1),
  typedName: z.string().min(1),
  method: z.literal("TYPED_NAME"),
  consentText: z.string().min(1),
  consentedAt: z.string().min(1),
  signedAt: z.string().min(1),
  sourceDocumentSha256: z.string().length(64),
  signedDocumentSha256: z.string().length(64),
  signatureRoles: z.array(z.string().min(1)).min(1),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
});

export function evidenceAppendix(
  evidence: Omit<SignatureEvidence, "signedDocumentSha256" | "ipAddress" | "userAgent"> &
    Partial<Pick<SignatureEvidence, "signedDocumentSha256" | "ipAddress" | "userAgent">>,
): PdfEvidenceAppendix {
  return {
    signingRequestId: evidence.signingRequestId,
    contractId: evidence.contractId,
    contractVersionId: evidence.contractVersionId,
    issuedVersion: evidence.issuedVersion,
    signerName: evidence.signerName,
    signerEmail: evidence.signerEmail,
    typedName: evidence.typedName,
    method: evidence.method,
    consentText: evidence.consentText,
    consentedAt: evidence.consentedAt,
    signedAt: evidence.signedAt,
    sourceDocumentSha256: evidence.sourceDocumentSha256,
    signatureRoles: evidence.signatureRoles,
  };
}

export function parseEvidenceJson(raw: string): SignatureEvidence {
  return signatureEvidenceSchema.parse(JSON.parse(raw));
}
