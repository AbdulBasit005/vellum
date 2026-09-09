import { z } from "zod";

export const SIGNATURE_METHOD = "TYPED_NAME" as const;

export const CONSENT_TEXT =
  "I have reviewed the issued contract snapshot identified on this page. I am the named signer, I consent to electronically sign this exact document, and I understand this records signature evidence rather than a claim that the signature is legally binding in every jurisdiction.";

export const signInputSchema = z.object({
  typedName: z.string().trim().min(2, "Type your name to sign.").max(120),
  consent: z
    .custom<true>((value) => value === true || value === "on" || value === "true", {
      message: "Confirm you have reviewed this issued snapshot and consent to sign.",
    })
    .transform(() => true as const),
});

export type SignInput = z.infer<typeof signInputSchema>;

export function normalizePersonName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

export function namesMatch(left: string, right: string) {
  return normalizePersonName(left) === normalizePersonName(right);
}
