-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "paidCents" INTEGER NOT NULL DEFAULT 0;

-- Recreate Payment as an auditable ledger row with a receipt snapshot.
DROP TABLE IF EXISTS "Payment";

CREATE TABLE "Payment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RECORDED',
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "receivedAt" DATETIME NOT NULL,
    "reference" TEXT,
    "notes" TEXT,
    "recordedById" TEXT NOT NULL,
    "reversedAt" DATETIME,
    "reversalReason" TEXT,
    "organizationName" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "clientCompany" TEXT,
    "invoiceNumber" TEXT NOT NULL,
    "invoiceTotalCents" INTEGER NOT NULL,
    "invoiceVersion" INTEGER NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "balanceAfterCents" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Payment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Payment_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Payment_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Payment_organizationId_number_key" ON "Payment"("organizationId", "number");
CREATE INDEX "Payment_organizationId_invoiceId_idx" ON "Payment"("organizationId", "invoiceId");
CREATE INDEX "Payment_organizationId_clientId_idx" ON "Payment"("organizationId", "clientId");
CREATE INDEX "Payment_organizationId_status_idx" ON "Payment"("organizationId", "status");
