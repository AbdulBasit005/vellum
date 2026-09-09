-- Optional paper texture for future PDF/invoice/receipt renders.
-- Does not rewrite stored signed-document bytes.
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "backgroundTextureStorageKey" TEXT;
