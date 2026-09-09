import { revalidatePath } from "next/cache";

/** Keep the dashboard and related list views in sync after writes. */
export function revalidateWorkspace(extra: string[] = []) {
  revalidatePath("/dashboard");
  for (const path of extra) {
    revalidatePath(path);
  }
}
