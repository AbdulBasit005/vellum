import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminAuthFrame } from "@/features/admin/components/admin-auth-frame";
import { AdminSignInForm } from "@/features/admin/auth/components/sign-in-form";
import { db } from "@/lib/db";
import { getPlatformAdmin } from "@/server/admin/session";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function AdminSignInPage() {
  const session = await getPlatformAdmin(db);
  if (session) {
    redirect("/admin");
  }

  return (
    <AdminAuthFrame
      title="Sign in"
      description="Platform operators only. Password and authenticator code required."
    >
      <AdminSignInForm />
    </AdminAuthFrame>
  );
}
