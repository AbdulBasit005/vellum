-- AlterTable
ALTER TABLE "SigningRequest" ADD COLUMN "sourceDocumentSha256" TEXT;
ALTER TABLE "SigningRequest" ADD COLUMN "viewedAt" DATETIME;
ALTER TABLE "SigningRequest" ADD COLUMN "consentedAt" DATETIME;
ALTER TABLE "SigningRequest" ADD COLUMN "completedAt" DATETIME;

UPDATE "SigningRequest" SET "status" = 'SENT' WHERE "status" = 'PENDING';

-- DropTable
PRAGMA foreign_keys=OFF;
DROP TABLE "Signature";

-- CreateTable
CREATE TABLE "Signature" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "signingRequestId" TEXT NOT NULL,
    "contractVersionId" TEXT NOT NULL,
    "issuedVersion" INTEGER NOT NULL,
    "userId" TEXT,
    "signerName" TEXT NOT NULL,
    "signerEmail" TEXT NOT NULL,
    "typedName" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "consentText" TEXT NOT NULL,
    "consentedAt" DATETIME NOT NULL,
    "signedAt" DATETIME NOT NULL,
    "sourceDocumentSha256" TEXT NOT NULL,
    "signedDocumentSha256" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Signature_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Signature_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Signature_signingRequestId_fkey" FOREIGN KEY ("signingRequestId") REFERENCES "SigningRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Signature_contractVersionId_fkey" FOREIGN KEY ("contractVersionId") REFERENCES "ContractVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Signature_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Signature_signingRequestId_key" ON "Signature"("signingRequestId");
CREATE INDEX "Signature_organizationId_contractId_idx" ON "Signature"("organizationId", "contractId");

-- CreateTable
CREATE TABLE "SignedDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "signingRequestId" TEXT NOT NULL,
    "signatureId" TEXT NOT NULL,
    "contractVersionId" TEXT NOT NULL,
    "issuedVersion" INTEGER NOT NULL,
    "sourceDocumentSha256" TEXT NOT NULL,
    "signedDocumentSha256" TEXT NOT NULL,
    "evidenceJson" TEXT NOT NULL,
    "pdfBytes" BLOB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SignedDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SignedDocument_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SignedDocument_signingRequestId_fkey" FOREIGN KEY ("signingRequestId") REFERENCES "SigningRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SignedDocument_signatureId_fkey" FOREIGN KEY ("signatureId") REFERENCES "Signature" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SignedDocument_contractVersionId_fkey" FOREIGN KEY ("contractVersionId") REFERENCES "ContractVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SignedDocument_signingRequestId_key" ON "SignedDocument"("signingRequestId");
CREATE UNIQUE INDEX "SignedDocument_signatureId_key" ON "SignedDocument"("signatureId");
CREATE INDEX "SignedDocument_organizationId_contractId_idx" ON "SignedDocument"("organizationId", "contractId");
PRAGMA foreign_keys=ON;
