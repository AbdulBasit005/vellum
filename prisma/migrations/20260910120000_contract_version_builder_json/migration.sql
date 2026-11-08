-- Additive snapshot of per-contract clause selection/order/edits.
-- Existing ContractVersion.body rows stay the source of truth for PDFs.
ALTER TABLE "ContractVersion" ADD COLUMN IF NOT EXISTS "builderJson" TEXT;
