import { startOfUtcDay } from "@/features/invoices/status";
import { CONTRACT_EXPIRING_WINDOW_DAYS } from "@/features/notifications/kinds";

export { CONTRACT_EXPIRING_WINDOW_DAYS };

/** Attention copy uses a tighter horizon than the metric window. */
export const CONTRACT_ATTENTION_DAYS = 7;

export function monthBoundsUtc(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end =
    now.getUTCMonth() === 11
      ? new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1))
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}

export function expiringWindow(now = new Date(), days = CONTRACT_EXPIRING_WINDOW_DAYS) {
  const start = startOfUtcDay(now);
  const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return { start, end };
}
