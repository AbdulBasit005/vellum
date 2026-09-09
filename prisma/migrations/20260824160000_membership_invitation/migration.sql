-- Team membership invitations (separate from portal SigningRequest tokens).
CREATE TABLE "MembershipInvitation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "invitedByUserId" TEXT NOT NULL,
    "acceptedUserId" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "lastSentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembershipInvitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MembershipInvitation_tokenHash_key" ON "MembershipInvitation"("tokenHash");

CREATE INDEX "MembershipInvitation_organizationId_status_idx" ON "MembershipInvitation"("organizationId", "status");

CREATE INDEX "MembershipInvitation_organizationId_email_idx" ON "MembershipInvitation"("organizationId", "email");

CREATE INDEX "MembershipInvitation_tokenHash_idx" ON "MembershipInvitation"("tokenHash");

-- At most one pending invite per organization email.
CREATE UNIQUE INDEX "MembershipInvitation_organizationId_email_pending_key"
ON "MembershipInvitation" ("organizationId", "email")
WHERE status = 'PENDING';

ALTER TABLE "MembershipInvitation" ADD CONSTRAINT "MembershipInvitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MembershipInvitation" ADD CONSTRAINT "MembershipInvitation_invitedByUserId_fkey" FOREIGN KEY ("invitedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MembershipInvitation" ADD CONSTRAINT "MembershipInvitation_acceptedUserId_fkey" FOREIGN KEY ("acceptedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
