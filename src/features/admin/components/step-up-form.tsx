import { AdminFormButton } from "@/features/admin/components/admin-form-button";
import { adminStepUpAction } from "@/features/admin/auth/step-up-actions";

/** Password + TOTP refresh for destructive admin actions (5-minute window). */
export function AdminStepUpForm() {
  return (
    <form action={adminStepUpAction} className="grid max-w-md gap-3 rounded-[var(--radius-md)] border border-line bg-paper-raised p-4">
      <div>
        <h2 className="text-sm font-medium">Confirm it’s you</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Suspending users/orgs or archiving used promos requires a fresh authenticator check.
        </p>
      </div>
      <input
        name="password"
        type="password"
        required
        autoComplete="current-password"
        placeholder="Password"
        className="h-10 rounded border border-line bg-paper px-3 text-sm"
      />
      <input
        name="totpCode"
        required
        autoComplete="one-time-code"
        placeholder="Authenticator or recovery code"
        className="h-10 rounded border border-line bg-paper px-3 text-sm"
      />
      <AdminFormButton>Verify step-up</AdminFormButton>
    </form>
  );
}
