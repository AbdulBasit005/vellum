import { Secret, TOTP } from "otpauth";
import { decryptSecret, encryptSecret } from "@/server/admin/crypto";

export function generateTotpSecret(): { secretBase32: string; encrypted: string } {
  const secret = new Secret({ size: 20 });
  return {
    secretBase32: secret.base32,
    encrypted: encryptSecret(secret.base32),
  };
}

export function totpUri(email: string, secretBase32: string): string {
  const totp = new TOTP({
    issuer: "Vellum Admin",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
  return totp.toString();
}

export function verifyTotpCode(encryptedSecret: string, code: string): boolean {
  const trimmed = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(trimmed)) return false;
  const secretBase32 = decryptSecret(encryptedSecret);
  const totp = new TOTP({
    issuer: "Vellum Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
  const delta = totp.validate({ token: trimmed, window: 1 });
  return delta !== null;
}
