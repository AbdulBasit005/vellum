import type { Prisma, PrismaClient } from "@prisma/client";
import { containsInsensitive } from "@/lib/search";
import { writeAuditLog } from "@/server/audit";
import { NotFoundError } from "@/server/errors";
import { forOrganization } from "@/server/tenant";
import {
  PAGE_SIZE,
  type ClientContactInput,
  type ClientInput,
  type ClientStatus,
} from "@/features/clients/schema";

type OrgScope = {
  organizationId: string;
};

function clientScope(organizationId: string, clientId: string) {
  return {
    id: clientId,
    ...forOrganization(organizationId),
    deletedAt: null,
  };
}

export function toPublicClient<T extends { organizationId: string }>(client: T) {
  return client;
}

export async function listClients(
  db: PrismaClient,
  input: OrgScope & {
    q?: string;
    status?: "all" | ClientStatus;
    page?: number;
  },
) {
  const page = input.page ?? 1;
  const q = input.q?.trim() ?? "";
  const where: Prisma.ClientWhereInput = {
    ...forOrganization(input.organizationId),
    deletedAt: null,
  };

  if (input.status && input.status !== "all") {
    where.status = input.status;
  }

  if (q) {
    where.OR = [
      { name: containsInsensitive(q) },
      { company: containsInsensitive(q) },
      { email: containsInsensitive(q) },
    ];
  }

  const [total, items] = await Promise.all([
    db.client.count({ where }),
    db.client.findMany({
      where,
      orderBy: [{ name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return {
    items,
    total,
    page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function listActiveClientsForSelect(db: PrismaClient, input: OrgScope) {
  return db.client.findMany({
    where: {
      ...forOrganization(input.organizationId),
      deletedAt: null,
      status: "ACTIVE",
    },
    orderBy: { name: "asc" },
    take: 200,
    select: { id: true, name: true, company: true },
  });
}

export async function getClientForOrg(
  db: PrismaClient,
  input: OrgScope & { clientId: string },
) {
  return db.client.findFirst({
    where: clientScope(input.organizationId, input.clientId),
  });
}

export async function getClientDetailForOrg(
  db: PrismaClient,
  input: OrgScope & { clientId: string },
) {
  return db.client.findFirst({
    where: clientScope(input.organizationId, input.clientId),
    include: {
      contacts: { orderBy: [{ isPrimary: "desc" }, { name: "asc" }] },
      clientNotes: { orderBy: { createdAt: "desc" }, take: 50 },
      documents: {
        where: { deletedAt: null, ...forOrganization(input.organizationId) },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
    },
  });
}

export async function createClient(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; data: ClientInput },
) {
  const client = await db.client.create({
    data: {
      organizationId: input.organizationId,
      name: input.data.name,
      company: emptyToNull(input.data.company),
      email: emptyToNull(input.data.email),
      phone: emptyToNull(input.data.phone),
      addressLine1: emptyToNull(input.data.addressLine1),
      addressLine2: emptyToNull(input.data.addressLine2),
      city: emptyToNull(input.data.city),
      region: emptyToNull(input.data.region),
      postalCode: emptyToNull(input.data.postalCode),
      country: emptyToNull(input.data.country),
      notes: emptyToNull(input.data.notes),
      status: input.data.status ?? "ACTIVE",
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "client.created",
      entityType: "client",
      entityId: client.id,
      metadata: { name: client.name },
    },
    db,
  );

  return client;
}

export async function updateClient(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; clientId: string; data: ClientInput },
) {
  const existing = await getClientForOrg(db, input);
  if (!existing) {
    throw new NotFoundError("Client not found.");
  }

  const client = await db.client.update({
    where: { id: existing.id },
    data: {
      name: input.data.name,
      company: emptyToNull(input.data.company),
      email: emptyToNull(input.data.email),
      phone: emptyToNull(input.data.phone),
      addressLine1: emptyToNull(input.data.addressLine1),
      addressLine2: emptyToNull(input.data.addressLine2),
      city: emptyToNull(input.data.city),
      region: emptyToNull(input.data.region),
      postalCode: emptyToNull(input.data.postalCode),
      country: emptyToNull(input.data.country),
      notes: emptyToNull(input.data.notes),
      status: input.data.status ?? existing.status,
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "client.edited",
      entityType: "client",
      entityId: client.id,
      metadata: { name: client.name },
    },
    db,
  );

  return client;
}

export async function addClientContact(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; clientId: string; data: ClientContactInput },
) {
  const client = await getClientForOrg(db, input);
  if (!client) {
    throw new NotFoundError("Client not found.");
  }

  const contact = await db.clientContact.create({
    data: {
      organizationId: input.organizationId,
      clientId: client.id,
      name: input.data.name,
      email: emptyToNull(input.data.email),
      phone: emptyToNull(input.data.phone),
      title: emptyToNull(input.data.title),
      isPrimary: Boolean(input.data.isPrimary),
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "client.contact_added",
      entityType: "client",
      entityId: client.id,
      metadata: { contactId: contact.id, name: contact.name },
    },
    db,
  );

  return contact;
}

export async function addClientNote(
  db: PrismaClient,
  input: OrgScope & { actorUserId: string; clientId: string; body: string },
) {
  const client = await getClientForOrg(db, input);
  if (!client) {
    throw new NotFoundError("Client not found.");
  }

  const note = await db.clientNote.create({
    data: {
      organizationId: input.organizationId,
      clientId: client.id,
      authorUserId: input.actorUserId,
      body: input.body,
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "client.note_added",
      entityType: "client",
      entityId: client.id,
      metadata: { noteId: note.id },
    },
    db,
  );

  return note;
}

export async function addClientDocument(
  db: PrismaClient,
  input: OrgScope & {
    actorUserId: string;
    clientId: string;
    fileName: string;
    contentType: string;
    byteSize: number;
    storageKey: string;
  },
) {
  const client = await getClientForOrg(db, input);
  if (!client) {
    throw new NotFoundError("Client not found.");
  }

  const document = await db.document.create({
    data: {
      organizationId: input.organizationId,
      clientId: client.id,
      kind: "CLIENT",
      fileName: input.fileName,
      contentType: input.contentType,
      byteSize: input.byteSize,
      storageKey: input.storageKey,
    },
  });

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: "document.uploaded",
      entityType: "client",
      entityId: client.id,
      metadata: { documentId: document.id, fileName: document.fileName },
    },
    db,
  );

  return document;
}

export async function getClientDocumentForOrg(
  db: PrismaClient,
  input: OrgScope & { clientId: string; documentId: string },
) {
  const client = await getClientForOrg(db, input);
  if (!client) {
    return null;
  }

  return db.document.findFirst({
    where: {
      id: input.documentId,
      clientId: client.id,
      deletedAt: null,
      ...forOrganization(input.organizationId),
    },
  });
}

export async function listClientActivity(
  db: PrismaClient,
  input: OrgScope & { clientId: string },
) {
  const client = await getClientForOrg(db, input);
  if (!client) {
    return null;
  }

  return db.auditLog.findMany({
    where: {
      ...forOrganization(input.organizationId),
      entityType: "client",
      entityId: client.id,
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { actor: { select: { name: true } } },
  });
}

function emptyToNull(value: string | undefined) {
  return value ? value : null;
}
