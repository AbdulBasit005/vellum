-- Employee records and immutable salary slip snapshots.
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "endDate" TIMESTAMP(3);
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "baseSalaryCents" INTEGER;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "currency" TEXT;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "notes" TEXT;

CREATE INDEX IF NOT EXISTS "Employee_organizationId_status_deletedAt_idx"
  ON "Employee"("organizationId", "status", "deletedAt");

ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "number" TEXT;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "basicCents" INTEGER;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "allowancesCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "deductionsCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "notes" TEXT;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "employeeName" TEXT;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "employeeTitle" TEXT;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "employeeEmail" TEXT;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "organizationName" TEXT;
ALTER TABLE "SalarySlip" ADD COLUMN IF NOT EXISTS "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "SalarySlip"
SET
  "number" = COALESCE("number", 'SLIP-' || "id"),
  "basicCents" = COALESCE("basicCents", "grossCents"),
  "employeeName" = COALESCE("employeeName", 'Employee'),
  "organizationName" = COALESCE("organizationName", 'Organization')
WHERE "number" IS NULL
   OR "basicCents" IS NULL
   OR "employeeName" IS NULL
   OR "organizationName" IS NULL;

ALTER TABLE "SalarySlip" ALTER COLUMN "number" SET NOT NULL;
ALTER TABLE "SalarySlip" ALTER COLUMN "basicCents" SET NOT NULL;
ALTER TABLE "SalarySlip" ALTER COLUMN "employeeName" SET NOT NULL;
ALTER TABLE "SalarySlip" ALTER COLUMN "organizationName" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "SalarySlip_organizationId_number_key"
  ON "SalarySlip"("organizationId", "number");

CREATE INDEX IF NOT EXISTS "SalarySlip_organizationId_employeeId_periodEnd_idx"
  ON "SalarySlip"("organizationId", "employeeId", "periodEnd");

CREATE INDEX IF NOT EXISTS "SalarySlip_organizationId_issuedAt_idx"
  ON "SalarySlip"("organizationId", "issuedAt");
