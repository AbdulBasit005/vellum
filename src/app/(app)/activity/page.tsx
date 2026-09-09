import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PermissionDenied } from "@/components/permission-denied";
import { ActivityFilters } from "@/features/activity/components/activity-filters";
import { activityActionOptions, activityEntityTypeOptions } from "@/features/activity/present";
import { isActivityAction, isActivityEntityType } from "@/features/activity/schema";
import { listActivityActors, listOrganizationActivity } from "@/features/activity/service";
import { db } from "@/lib/db";
import { formatDateTimeUtc } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { requireOrganization } from "@/server/session";

export const metadata: Metadata = { title: "Activity" };

type SearchParams = Promise<{
  from?: string;
  to?: string;
  actorUserId?: string;
  action?: string;
  entityType?: string;
  cursor?: string;
  organizationId?: string;
}>;

export default async function ActivityPage({ searchParams }: { searchParams: SearchParams }) {
  const context = await requireOrganization();
  if (!hasPermission(context.role, "audit:read")) {
    return (
      <PermissionDenied
        title="You do not have permission to view activity"
        description="Ask an owner or admin if you need the organization audit log."
      />
    );
  }

  const params = await searchParams;
  const from = params.from?.trim() ?? "";
  const to = params.to?.trim() ?? "";
  const actorUserId = params.actorUserId?.trim() ?? "";
  const action = params.action && isActivityAction(params.action) ? params.action : "";
  const entityType = params.entityType && isActivityEntityType(params.entityType) ? params.entityType : "";
  const cursor = params.cursor?.trim() || undefined;
  const filtered = Boolean(from || to || actorUserId || action || entityType);

  const [actors, result] = await Promise.all([
    listActivityActors(db, context.organizationId),
    listOrganizationActivity(db, {
      organizationId: context.organizationId,
      from: from || undefined,
      to: to || undefined,
      actorUserId: actorUserId || undefined,
      action: action || undefined,
      entityType: entityType || undefined,
      cursor,
    }),
  ]);

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">Read-only timeline of organization events. Newest first.</p>

      <ActivityFilters
        from={from}
        to={to}
        actorUserId={actorUserId}
        action={action}
        entityType={entityType}
        actors={actors}
      />

      {result.items.length === 0 ? (
        <EmptyState
          title={filtered ? "No matching activity" : "No activity yet"}
          description={
            filtered
              ? "Try a different date range, actor, action, or record type."
              : "Events appear here as people create, send, sign, invoice, and record payments."
          }
        />
      ) : (
        <>
          <ol className="divide-y divide-line border border-line bg-paper-raised">
            {result.items.map((item) => (
              <li key={item.id} className="px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  {item.href ? (
                    <Link href={item.href} className="font-medium text-seal hover:underline">
                      {item.headline}
                    </Link>
                  ) : (
                    <p className="font-medium">{item.headline}</p>
                  )}
                  <time
                    className="shrink-0 text-xs tabular text-ink-muted"
                    dateTime={item.createdAt.toISOString()}
                  >
                    {formatDateTimeUtc(item.createdAt)}
                  </time>
                </div>
                <p className="mt-1 text-sm text-ink-muted">
                  {actionLabelFor(item.action)} · {entityTypeLabelFor(item.entityType)}
                  {item.actorName ? ` · ${item.actorName}` : ""}
                </p>
                {item.metadata.length > 0 ? (
                  <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                    {item.metadata.map((entry) => (
                      <div key={entry.key} className="flex gap-1">
                        <dt>{entry.label}</dt>
                        <dd className="text-ink">{entry.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </li>
            ))}
          </ol>
          <Pagination
            from={from}
            to={to}
            actorUserId={actorUserId}
            action={action}
            entityType={entityType}
            cursor={cursor}
            nextCursor={result.nextCursor}
          />
        </>
      )}
    </div>
  );
}

function actionLabelFor(action: string) {
  return activityActionOptions().find((option) => option.value === action)?.label ?? action;
}

function entityTypeLabelFor(entityType: string) {
  return activityEntityTypeOptions().find((option) => option.value === entityType)?.label ?? entityType;
}

function Pagination({
  from,
  to,
  actorUserId,
  action,
  entityType,
  cursor,
  nextCursor,
}: {
  from: string;
  to: string;
  actorUserId: string;
  action: string;
  entityType: string;
  cursor?: string;
  nextCursor: string | null;
}) {
  if (!cursor && !nextCursor) return null;

  function href(next?: string | null) {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (actorUserId) params.set("actorUserId", actorUserId);
    if (action) params.set("action", action);
    if (entityType) params.set("entityType", entityType);
    if (next) params.set("cursor", next);
    const query = params.toString();
    return query ? `/activity?${query}` : "/activity";
  }

  return (
    <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
      <p className="text-ink-muted">{cursor ? "Older page" : "Newest events"}</p>
      <div className="flex gap-2">
        {cursor ? (
          <Link href={href(null)} className="inline-flex h-10 items-center px-2 text-seal hover:underline">
            Newest
          </Link>
        ) : (
          <span className="inline-flex h-10 items-center px-2 text-ink-faint">Newest</span>
        )}
        {nextCursor ? (
          <Link href={href(nextCursor)} className="inline-flex h-10 items-center px-2 text-seal hover:underline">
            Older
          </Link>
        ) : (
          <span className="inline-flex h-10 items-center px-2 text-ink-faint">Older</span>
        )}
      </div>
    </nav>
  );
}
