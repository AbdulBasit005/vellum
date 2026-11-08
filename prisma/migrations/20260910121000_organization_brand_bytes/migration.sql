-- Persist branding images in Postgres so logos survive ephemeral disks.
-- Existing logoStorageKey / backgroundTextureStorageKey paths remain valid.
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "logoBytes" BYTEA;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "logoContentType" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "textureBytes" BYTEA;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "textureContentType" TEXT;
