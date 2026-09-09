import type { EmailProvider, SendEmailInput, SendEmailResult } from "@/server/email/types";

const RESEND_TIMEOUT_MS = 15_000;

export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend";

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [input.toName ? `${input.toName} <${input.to}>` : input.to],
        subject: input.subject,
        text: input.text,
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(detail.slice(0, 300) || `Resend returned ${response.status}.`);
    }

    const body = (await response.json()) as { id?: string };
    return { id: body.id ?? `resend_${Date.now()}` };
  }
}
