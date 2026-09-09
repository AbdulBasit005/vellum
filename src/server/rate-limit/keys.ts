import { sha256Hex } from "@/lib/hash";
import { requestMetadata } from "@/lib/request-meta";

export function clientIpFromHeaders(headerList: Headers | null | undefined): string {
  if (!headerList) return "unknown";
  return requestMetadata(headerList).ipAddress?.toLowerCase() || "unknown";
}

export function normalizeEmailIdentifier(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Opaque bucket key. Values (email, IP, token) are hashed so the store never
 * holds passwords, raw portal tokens, or plaintext emails.
 */
export function rateLimitKey(scope: string, kind: "ip" | "id" | "org", value: string): string {
  return `rl:${scope}:${kind}:${sha256Hex(value)}`;
}
