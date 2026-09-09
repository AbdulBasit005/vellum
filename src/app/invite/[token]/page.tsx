import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AcceptInvitationButton } from "@/features/members/components/accept-invitation-button";
import { previewInvitation } from "@/features/members/service";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Team invitation" };

type Params = { params: Promise<{ token: string }> };

export default async function InviteAcceptPage({ params }: Params) {
  const { token } = await params;
  const preview = await previewInvitation(db, token);
  const session = await auth();

  if (!preview) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-4 py-10">
        <Alert tone="danger" title="This invitation is no longer valid." />
        <Link href="/sign-in" className="text-sm text-seal hover:underline">
          Sign in
        </Link>
      </main>
    );
  }

  if (preview.status !== "PENDING") {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-4 py-10">
        <Alert
          tone="warning"
          title={
            preview.status === "EXPIRED"
              ? "This invitation has expired."
              : "This invitation is no longer available."
          }
        />
        <Link href="/sign-in" className="text-sm text-seal hover:underline">
          Sign in
        </Link>
      </main>
    );
  }

  const signedIn = Boolean(session?.user?.id);
  const emailMatches =
    signedIn &&
    session?.user?.email &&
    session.user.email.trim().toLowerCase() === preview.email.toLowerCase();

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-4 py-10">
      <div>
        <p className="text-sm text-ink-muted">Team invitation</p>
        <h1 className="font-serif text-3xl">{preview.organizationName}</h1>
        <p className="mt-2 text-sm text-ink-muted">
          You were invited as <Badge tone="seal">{preview.role.toLowerCase()}</Badge>. Expires{" "}
          {formatDate(preview.expiresAt)}.
        </p>
      </div>

      <dl className="grid gap-2 border border-line bg-paper-raised px-4 py-3 text-sm">
        <div className="flex gap-3">
          <dt className="w-24 text-ink-muted">Email</dt>
          <dd>{preview.email}</dd>
        </div>
      </dl>

      {!signedIn ? (
        <div className="grid gap-2">
          <Alert tone="info" title="Sign in to accept">
            {`Use ${preview.email}. If you do not have an account yet, create one with that email first.`}
          </Alert>
          <div className="flex flex-wrap gap-3 text-sm">
            <Link
              href={`/sign-in?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`}
              className="text-seal hover:underline"
            >
              Sign in
            </Link>
            <Link
              href={`/sign-up?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`}
              className="text-seal hover:underline"
            >
              Create account
            </Link>
          </div>
        </div>
      ) : !emailMatches ? (
        <Alert tone="danger" title="Wrong account">
          {`Sign in as ${preview.email} to accept this invitation.`}
        </Alert>
      ) : (
        <AcceptInvitationButton token={token} />
      )}
    </main>
  );
}
