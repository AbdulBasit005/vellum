import type { OrgAccessStatus } from "@/server/billing/access";

export function AccessStatusBanner({ accessStatus }: { accessStatus: OrgAccessStatus }) {
  if (accessStatus === "FULL") return null;

  const copy =
    accessStatus === "SUSPENDED"
      ? "This organization is suspended. You can view existing records, but paid writes are blocked."
      : "This organization is restricted. You can view and export existing records; new paid writes are blocked.";

  return (
    <div
      role="status"
      className="border-b border-line bg-paper-sunken px-4 py-2 text-sm text-ink md:px-6"
    >
      {copy}
    </div>
  );
}
