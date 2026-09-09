import type { Metadata } from "next";
import Link from "next/link";
import { AuthFrame } from "@/features/auth/auth-frame";
import { CreateOrganizationForm } from "@/features/auth/auth-form";
import { db } from "@/lib/db";
import { findActiveMembership } from "@/server/membership";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Create organization" };

export default async function OnboardingPage() {
  const session = await requireUser();

  const membership = await findActiveMembership(
    db,
    session.user.id,
    session.organizationId,
  );
  if (membership) {
    return (
      <AuthFrame
        title="Workspace already connected"
        description="Your account already has an active organization membership."
      >
        <div className="grid gap-3">
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center justify-center rounded-[var(--radius-md)] bg-seal px-3.5 text-sm font-medium text-paper-raised hover:bg-seal-hover"
          >
            Go to dashboard
          </Link>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title="Create your organization"
      description="Vellum isolates every record by organization. Start with the workspace you work in."
    >
      <CreateOrganizationForm />
    </AuthFrame>
  );
}
