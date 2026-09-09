import type { PrismaClient } from "@prisma/client";
import {
  createClient,
  getClientDetailForOrg,
  getClientForOrg,
  listClients,
  toPublicClient,
  updateClient,
} from "@/features/clients/service";
import { clientInputSchema, type ClientInput } from "@/features/clients/schema";
import { authorizeApiRequest, type ApiAuthIdentity } from "@/server/api-auth";

export type AccessSession = ApiAuthIdentity;

export type JsonResponse<T> = {
  status: number;
  body: T;
};

const NOT_FOUND = "Client not found.";

function publicError(message: string) {
  return { error: message };
}

export async function handleListClients(
  db: PrismaClient,
  session: AccessSession | null,
  query: { q?: string; status?: string; page?: number },
) {
  const authz = await authorizeApiRequest(db, session, "clients:read");
  if (!authz.ok) return authz.response;

  const result = await listClients(db, {
    organizationId: authz.organizationId,
    q: query.q,
    status: query.status === "ACTIVE" || query.status === "ARCHIVED" ? query.status : "all",
    page: query.page,
  });

  return {
    status: 200,
    body: {
      items: result.items.map(toPublicClient),
      total: result.total,
      page: result.page,
      pageCount: result.pageCount,
    },
  };
}

export async function handleGetClient(
  db: PrismaClient,
  session: AccessSession | null,
  clientId: string,
) {
  const authz = await authorizeApiRequest(db, session, "clients:read");
  if (!authz.ok) return authz.response;

  const client = await getClientDetailForOrg(db, {
    organizationId: authz.organizationId,
    clientId,
  });

  if (!client) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  return { status: 200, body: { client: toPublicClient(client) } };
}

export async function handleCreateClient(
  db: PrismaClient,
  session: AccessSession | null,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "clients:write");
  if (!authz.ok) return authz.response;

  const parsed = clientInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the client details and try again.") };
  }

  const client = await createClient(db, {
    organizationId: authz.organizationId,
    actorUserId: authz.userId,
    data: parsed.data,
  });

  return { status: 201, body: { client: toPublicClient(client) } };
}

export async function handleUpdateClient(
  db: PrismaClient,
  session: AccessSession | null,
  clientId: string,
  raw: Record<string, unknown>,
) {
  const authz = await authorizeApiRequest(db, session, "clients:write");
  if (!authz.ok) return authz.response;

  const parsed = clientInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 400, body: publicError("Check the client details and try again.") };
  }

  const existing = await getClientForOrg(db, {
    organizationId: authz.organizationId,
    clientId,
  });
  if (!existing) {
    return { status: 404, body: publicError(NOT_FOUND) };
  }

  const client = await updateClient(db, {
    organizationId: authz.organizationId,
    actorUserId: authz.userId,
    clientId,
    data: parsed.data satisfies ClientInput,
  });

  return { status: 200, body: { client: toPublicClient(client) } };
}

export function responseLeaksClient(body: unknown, secret: string) {
  return JSON.stringify(body).includes(secret);
}
