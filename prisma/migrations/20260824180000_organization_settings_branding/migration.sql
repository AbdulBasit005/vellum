-- Organization settings and branding (additive; does not touch snapshots).
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "website" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "contactEmail" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "phone" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "addressLine1" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "addressLine2" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "city" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "region" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "postalCode" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "country" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "defaultCurrency" TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "defaultPaymentTerms" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "logoStorageKey" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "brandColor" TEXT;
