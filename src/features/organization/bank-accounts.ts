import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import {
  bankPaymentFieldsSchema,
  hasBankPayment,
  labeledBankPaymentFromRow,
  type LabeledBankPayment,
} from "@/lib/bank-payment";
import { writeAuditLog } from "@/server/audit";
import { NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";

export const bankAccountInputSchema = bankPaymentFieldsSchema.extend({
  label: z.string().trim().min(1, "Enter a label.").max(80),
  isDefault: z.boolean().optional(),
});

export type BankAccountInput = z.infer<typeof bankAccountInputSchema>;

export type PublicBankAccount = LabeledBankPayment & {
  id: string;
  isDefault: boolean;
  sortOrder: number;
};

function toPublic(row: {
  id: string;
  label: string;
  bankName: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  bankIban: string | null;
  bankSwiftOrBic: string | null;
  isDefault: boolean;
  sortOrder: number;
}): PublicBankAccount {
  return {
    id: row.id,
    isDefault: row.isDefault,
    sortOrder: row.sortOrder,
    ...labeledBankPaymentFromRow(row),
  };
}

export async function listBankAccountsForOrg(db: PrismaClient, organizationId: string) {
  const rows = await db.organizationBankAccount.findMany({
    where: { ...forOrganization(organizationId), deletedAt: null },
    orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(toPublic);
}

export async function createBankAccountForOrg(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    data: BankAccountInput;
  },
) {
  const existing = await listBankAccountsForOrg(db, input.organizationId);
  const makeDefault = input.data.isDefault === true || existing.length === 0;
  const sortOrder = existing.length === 0 ? 0 : Math.max(...existing.map((row) => row.sortOrder)) + 1;

  const created = await db.$transaction(async (tx) => {
    if (makeDefault) {
      await tx.organizationBankAccount.updateMany({
        where: { organizationId: input.organizationId, deletedAt: null },
        data: { isDefault: false },
      });
    }
    const row = await tx.organizationBankAccount.create({
      data: {
        organizationId: input.organizationId,
        label: input.data.label,
        bankName: input.data.bankName ?? null,
        bankAccountName: input.data.bankAccountName ?? null,
        bankAccountNumber: input.data.bankAccountNumber ?? null,
        bankIban: input.data.bankIban ?? null,
        bankSwiftOrBic: input.data.bankSwiftOrBic ?? null,
        isDefault: makeDefault,
        sortOrder,
      },
    });
    if (makeDefault) {
      await tx.organization.update({
        where: { id: input.organizationId },
        data: {
          bankName: row.bankName,
          bankAccountName: row.bankAccountName,
          bankAccountNumber: row.bankAccountNumber,
          bankIban: row.bankIban,
          bankSwiftOrBic: row.bankSwiftOrBic,
        },
      });
    }
    return row;
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.bank_account_created",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { bankAccountId: created.id, label: created.label },
    },
    db,
  );

  return toPublic(created);
}

export async function updateBankAccountForOrg(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    bankAccountId: string;
    data: BankAccountInput;
  },
) {
  const existing = await db.organizationBankAccount.findFirst({
    where: {
      id: input.bankAccountId,
      organizationId: input.organizationId,
      deletedAt: null,
    },
  });
  if (!existing) throw new NotFoundError();

  const makeDefault = input.data.isDefault === true || existing.isDefault;

  const updated = await db.$transaction(async (tx) => {
    if (makeDefault) {
      await tx.organizationBankAccount.updateMany({
        where: { organizationId: input.organizationId, deletedAt: null },
        data: { isDefault: false },
      });
    }
    const row = await tx.organizationBankAccount.update({
      where: { id: existing.id },
      data: {
        label: input.data.label,
        bankName: input.data.bankName ?? null,
        bankAccountName: input.data.bankAccountName ?? null,
        bankAccountNumber: input.data.bankAccountNumber ?? null,
        bankIban: input.data.bankIban ?? null,
        bankSwiftOrBic: input.data.bankSwiftOrBic ?? null,
        isDefault: makeDefault,
      },
    });
    if (makeDefault) {
      await tx.organization.update({
        where: { id: input.organizationId },
        data: {
          bankName: row.bankName,
          bankAccountName: row.bankAccountName,
          bankAccountNumber: row.bankAccountNumber,
          bankIban: row.bankIban,
          bankSwiftOrBic: row.bankSwiftOrBic,
        },
      });
    }
    return row;
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.bank_account_updated",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { bankAccountId: updated.id, label: updated.label },
    },
    db,
  );

  return toPublic(updated);
}

export async function deleteBankAccountForOrg(
  db: PrismaClient,
  input: {
    organizationId: string;
    actorUserId: string;
    bankAccountId: string;
  },
) {
  const existing = await db.organizationBankAccount.findFirst({
    where: {
      id: input.bankAccountId,
      organizationId: input.organizationId,
      deletedAt: null,
    },
  });
  if (!existing) throw new NotFoundError();

  await db.$transaction(async (tx) => {
    await tx.organizationBankAccount.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), isDefault: false },
    });
    if (existing.isDefault) {
      const next = await tx.organizationBankAccount.findFirst({
        where: { organizationId: input.organizationId, deletedAt: null },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
      if (next) {
        await tx.organizationBankAccount.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
        await tx.organization.update({
          where: { id: input.organizationId },
          data: {
            bankName: next.bankName,
            bankAccountName: next.bankAccountName,
            bankAccountNumber: next.bankAccountNumber,
            bankIban: next.bankIban,
            bankSwiftOrBic: next.bankSwiftOrBic,
          },
        });
      } else {
        await tx.organization.update({
          where: { id: input.organizationId },
          data: {
            bankName: null,
            bankAccountName: null,
            bankAccountNumber: null,
            bankIban: null,
            bankSwiftOrBic: null,
          },
        });
      }
    }
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "organization.bank_account_deleted",
      entityType: "organization",
      entityId: input.organizationId,
      metadata: { bankAccountId: existing.id, label: existing.label },
    },
    db,
  );
}

export function accountsFromIds(
  all: PublicBankAccount[],
  selectedIds: string[],
): LabeledBankPayment[] {
  const byId = new Map(all.map((account) => [account.id, account]));
  const ordered: LabeledBankPayment[] = [];
  for (const id of selectedIds) {
    const account = byId.get(id);
    if (account && hasBankPayment(account)) {
      ordered.push({
        label: account.label,
        bankName: account.bankName,
        bankAccountName: account.bankAccountName,
        bankAccountNumber: account.bankAccountNumber,
        bankIban: account.bankIban,
        bankSwiftOrBic: account.bankSwiftOrBic,
      });
    }
  }
  return ordered;
}
