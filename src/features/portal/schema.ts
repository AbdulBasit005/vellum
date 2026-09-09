import { z } from "zod";

export const SIGNING_REQUEST_STATUSES = [
  "SENT",
  "VIEWED",
  "ACCEPTED",
  "COMPLETED",
  "DECLINED",
  "EXPIRED",
  "REVOKED",
] as const;

export type SigningRequestStatus = (typeof SIGNING_REQUEST_STATUSES)[number];

export const OPEN_INVITE_STATUSES = ["SENT", "VIEWED"] as const;

export const inviteInputSchema = z.object({
  signerName: z.string().trim().min(2, "Enter the signer name.").max(120),
  signerEmail: z.string().trim().email("Enter a valid email address.").max(200),
  expiresInDays: z.coerce.number().int().min(1).max(90).optional().default(14),
});

export type InviteInput = z.infer<typeof inviteInputSchema>;

export function isOpenInviteStatus(status: string): status is (typeof OPEN_INVITE_STATUSES)[number] {
  return OPEN_INVITE_STATUSES.includes(status as (typeof OPEN_INVITE_STATUSES)[number]);
}
