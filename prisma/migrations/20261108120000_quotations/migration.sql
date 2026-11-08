-- CreateTable
CREATE TABLE "Quotation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "title" TEXT NOT NULL,
    "subject" TEXT,
    "introBody" TEXT,
    "closingBody" TEXT,
    "recipientTitle" TEXT,
    "signatoryName" TEXT,
    "signatoryTitle" TEXT,
    "validUntil" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3),
    "serviceChargeCents" INTEGER NOT NULL DEFAULT 0,
    "packagesJson" TEXT NOT NULL,
    "servicesTitle" TEXT,
    "servicesIntro" TEXT,
    "servicesJson" TEXT NOT NULL,
    "termsJson" TEXT NOT NULL,
    "subtotalCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "clientName" TEXT,
    "clientCompany" TEXT,
    "clientEmail" TEXT,
    "clientAddress" TEXT,
    "organizationName" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quotation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Quotation_organizationId_number_key" ON "Quotation"("organizationId", "number");

-- CreateIndex
CREATE INDEX "Quotation_organizationId_deletedAt_idx" ON "Quotation"("organizationId", "deletedAt");

-- CreateIndex
CREATE INDEX "Quotation_organizationId_status_deletedAt_idx" ON "Quotation"("organizationId", "status", "deletedAt");

-- CreateIndex
CREATE INDEX "Quotation_organizationId_clientId_deletedAt_idx" ON "Quotation"("organizationId", "clientId", "deletedAt");

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
