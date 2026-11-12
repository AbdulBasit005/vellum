import { db } from "@/lib/db";
import { handleAdminSession } from "@/features/admin/access";

export const dynamic = "force-dynamic";

export async function GET() {
  return handleAdminSession(db);
}
