-- AlterTable
ALTER TABLE "Contract" ADD COLUMN "description" TEXT;
ALTER TABLE "Contract" ADD COLUMN "valueCents" INTEGER;
ALTER TABLE "Contract" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE "Contract" ADD COLUMN "startDate" DATETIME;
ALTER TABLE "Contract" ADD COLUMN "endDate" DATETIME;
ALTER TABLE "Contract" ADD COLUMN "paymentTerms" TEXT;
ALTER TABLE "Contract" ADD COLUMN "completedAt" DATETIME;

-- AlterTable
ALTER TABLE "ContractVersion" ADD COLUMN "title" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ContractVersion" ADD COLUMN "description" TEXT;
ALTER TABLE "ContractVersion" ADD COLUMN "valueCents" INTEGER;
ALTER TABLE "ContractVersion" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE "ContractVersion" ADD COLUMN "startDate" DATETIME;
ALTER TABLE "ContractVersion" ADD COLUMN "endDate" DATETIME;
ALTER TABLE "ContractVersion" ADD COLUMN "paymentTerms" TEXT;
ALTER TABLE "ContractVersion" ADD COLUMN "clientName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ContractVersion" ADD COLUMN "clientCompany" TEXT;
ALTER TABLE "ContractVersion" ADD COLUMN "organizationName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ContractVersion" ADD COLUMN "isImmutable" BOOLEAN NOT NULL DEFAULT false;
