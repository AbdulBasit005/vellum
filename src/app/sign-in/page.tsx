import type { Metadata } from "next";
import { AuthFrame } from "@/features/auth/auth-frame";
import { SignInForm } from "@/features/auth/auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthFrame title="Sign in" description="Use the email and password for your Vellum account.">
      <SignInForm />
    </AuthFrame>
  );
}
