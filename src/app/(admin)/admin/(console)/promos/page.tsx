import type { Metadata } from "next";
import { createPromoAction, deletePromoAction, togglePromoAction } from "@/features/admin/actions";
import { AdminFormButton } from "@/features/admin/components/admin-form-button";
import { AdminStepUpForm } from "@/features/admin/components/step-up-form";
import { db } from "@/lib/db";
import { hasFreshStepUp, requirePlatformAdminPage } from "@/server/admin/session";

export const metadata: Metadata = { title: "Promos" };

export default async function AdminPromosPage() {
  const admin = await requirePlatformAdminPage(db);
  const stepUpFresh = hasFreshStepUp(admin);
  const promos = await db.promoCode.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="font-serif text-2xl tracking-tight">Promo codes</h1>
        <p className="mt-1 text-sm text-ink-muted">
          After any redemption, type/value/currency are immutable. Used codes archive instead of hard delete.
        </p>
      </div>

      {!stepUpFresh ? <AdminStepUpForm /> : null}

      <section className="rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
        <h2 className="text-sm font-medium">Create promo</h2>
        <form action={createPromoAction} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input name="code" required placeholder="Code" className="h-10 rounded border border-line bg-paper px-3 text-sm" />
          <select name="type" className="h-10 rounded border border-line bg-paper px-3 text-sm" defaultValue="PERCENT">
            <option value="PERCENT">Percent</option>
            <option value="FIXED">Fixed</option>
          </select>
          <input name="value" type="number" required min={1} placeholder="Value" className="h-10 rounded border border-line bg-paper px-3 text-sm" />
          <input name="currency" placeholder="Currency (FIXED)" className="h-10 rounded border border-line bg-paper px-3 text-sm" />
          <select name="discountDuration" className="h-10 rounded border border-line bg-paper px-3 text-sm" defaultValue="ONCE">
            <option value="ONCE">Once</option>
            <option value="REPEATING">Repeating</option>
            <option value="FOREVER">Forever</option>
          </select>
          <input name="repeatingMonths" type="number" min={1} placeholder="Repeating months" className="h-10 rounded border border-line bg-paper px-3 text-sm" />
          <input name="maxRedemptions" type="number" min={1} placeholder="Max redemptions" className="h-10 rounded border border-line bg-paper px-3 text-sm" />
          <input name="planKeys" placeholder="Plan keys (comma)" className="h-10 rounded border border-line bg-paper px-3 text-sm" />
          <div className="sm:col-span-2 lg:col-span-3">
            <AdminFormButton>Create promo</AdminFormButton>
          </div>
        </form>
      </section>

      <div className="overflow-x-auto rounded-[var(--radius-md)] border border-line">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-paper-sunken text-ink-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Code</th>
              <th className="px-3 py-2 font-medium">Offer</th>
              <th className="px-3 py-2 font-medium">Redemptions</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {promos.map((promo) => (
              <tr key={promo.id} className="border-t border-line">
                <td className="px-3 py-3 font-medium">{promo.code}</td>
                <td className="px-3 py-3">
                  {promo.type === "PERCENT" ? `${promo.value}%` : `${promo.value} ${promo.currency}`} ·{" "}
                  {promo.discountDuration}
                </td>
                <td className="px-3 py-3">
                  {promo.redeemedCount}
                  {promo.maxRedemptions != null ? ` / ${promo.maxRedemptions}` : ""}
                </td>
                <td className="px-3 py-3">
                  {promo.deletedAt ? "archived" : promo.active ? "active" : "inactive"}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-2">
                    {!promo.deletedAt ? (
                      <form action={togglePromoAction}>
                        <input type="hidden" name="promoId" value={promo.id} />
                        <input type="hidden" name="active" value={promo.active ? "false" : "true"} />
                        <AdminFormButton>{promo.active ? "Deactivate" : "Activate"}</AdminFormButton>
                      </form>
                    ) : null}
                    {!promo.deletedAt ? (
                      <form action={deletePromoAction}>
                        <input type="hidden" name="promoId" value={promo.id} />
                        <AdminFormButton>Delete</AdminFormButton>
                      </form>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
