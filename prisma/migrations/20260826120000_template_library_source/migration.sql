-- Org-scoped library install identity. Multiple NULL sourceKey values remain allowed.
ALTER TABLE "Template" ADD COLUMN IF NOT EXISTS "sourceKey" TEXT;
ALTER TABLE "Template" ADD COLUMN IF NOT EXISTS "sourceVersion" INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS "Template_organizationId_sourceKey_key" ON "Template"("organizationId", "sourceKey");
