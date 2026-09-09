-- Multiple org bank accounts + invoice/salary-slip JSON snapshots.
CREATE TABLE "OrganizationBankAccount" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "bankName" TEXT,
    "bankAccountName" TEXT,
    "bankAccountNumber" TEXT,
    "bankIban" TEXT,
    "bankSwiftOrBic" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationBankAccount_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OrganizationBankAccount_organizationId_deletedAt_sortOrder_idx"
  ON "OrganizationBankAccount"("organizationId", "deletedAt", "sortOrder");

ALTER TABLE "OrganizationBankAccount"
  ADD CONSTRAINT "OrganizationBankAccount_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "OrganizationBankAccount" (
  "id",
  "organizationId",
  "label",
  "bankName",
  "bankAccountName",
  "bankAccountNumber",
  "bankIban",
  "bankSwiftOrBic",
  "isDefault",
  "sortOrder",
  "createdAt",
  "updatedAt"
)
SELECT
  'migrated_' || "id",
  "id",
  'Primary',
  "bankName",
  "bankAccountName",
  "bankAccountNumber",
  "bankIban",
  "bankSwiftOrBic",
  true,
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Organization"
WHERE COALESCE(
  "bankName",
  "bankAccountName",
  "bankAccountNumber",
  "bankIban",
  "bankSwiftOrBic"
) IS NOT NULL;

ALTER TABLE "Invoice" ADD COLUMN "bankAccountsJson" TEXT;
ALTER TABLE "InvoiceVersion" ADD COLUMN "bankAccountsJson" TEXT;
ALTER TABLE "SalarySlip" ADD COLUMN "linesJson" TEXT;
