export type SendEmailInput = {
  to: string;
  toName?: string | null;
  subject: string;
  text: string;
};

export type SendEmailResult = {
  id: string;
};

export type EmailProvider = {
  name: string;
  send(input: SendEmailInput): Promise<SendEmailResult>;
};
