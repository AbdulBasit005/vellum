import { z } from "zod";

export const adminSignInSchema = z.object({
  email: z.string().trim().email("Enter a valid email.").max(320),
  password: z.string().min(1, "Enter your password.").max(200),
  totpCode: z
    .string()
    .trim()
    .min(6, "Enter your authenticator code.")
    .max(64, "Enter your authenticator or recovery code."),
});

export type AdminSignInInput = z.infer<typeof adminSignInSchema>;
