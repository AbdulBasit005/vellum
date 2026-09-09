import type { EmailProvider, SendEmailInput, SendEmailResult } from "@/server/email/types";

export class ConsoleEmailProvider implements EmailProvider {
  readonly name = "console";
  readonly sent: SendEmailInput[] = [];

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    this.sent.push(input);
    const id = `console_${this.sent.length}`;
    if (process.env.NODE_ENV !== "test") {
      console.info(`[email:${this.name}] ${input.to} — ${input.subject}\n${input.text}`);
    }
    return { id };
  }
}

export class MemoryEmailProvider implements EmailProvider {
  readonly name = "memory";
  readonly sent: SendEmailInput[] = [];

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    this.sent.push({ ...input });
    return { id: `memory_${this.sent.length}` };
  }
}

export class FailingEmailProvider implements EmailProvider {
  readonly name = "failing";
  failuresRemaining: number;

  constructor(failures = Number.POSITIVE_INFINITY) {
    this.failuresRemaining = failures;
  }

  async send(): Promise<SendEmailResult> {
    if (this.failuresRemaining > 0) {
      this.failuresRemaining -= 1;
      throw new Error("Email provider unavailable.");
    }
    return { id: "failing_recovered" };
  }
}
