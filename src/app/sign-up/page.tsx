import type { Metadata } from "next";
import { AuthFrame } from "@/features/auth/auth-frame";
import { SignUpForm } from "@/features/auth/auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <AuthFrame
      title="Create an account"
      description="Start a workspace for your organization’s contracts and billing."
    >
      <SignUpForm />
    </AuthFrame>
  );
}
