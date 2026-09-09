-- Bank transfer details for organization defaults and invoice snapshots.
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "bankName" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "bankAccountName" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "bankAccountNumber" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "bankIban" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "bankSwiftOrBic" TEXT;

ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "bankName" TEXT;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "bankAccountName" TEXT;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "bankAccountNumber" TEXT;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "bankIban" TEXT;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "bankSwiftOrBic" TEXT;

ALTER TABLE "InvoiceVersion" ADD COLUMN IF NOT EXISTS "bankName" TEXT;
ALTER TABLE "InvoiceVersion" ADD COLUMN IF NOT EXISTS "bankAccountName" TEXT;
ALTER TABLE "InvoiceVersion" ADD COLUMN IF NOT EXISTS "bankAccountNumber" TEXT;
ALTER TABLE "InvoiceVersion" ADD COLUMN IF NOT EXISTS "bankIban" TEXT;
ALTER TABLE "InvoiceVersion" ADD COLUMN IF NOT EXISTS "bankSwiftOrBic" TEXT;
