import type { Metadata } from "next";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";

export const metadata: Metadata = { title: "Review agreement" };

export default function ReviewLayout({ children }: { children: React.ReactNode }) {
  return <ConfirmProvider>{children}</ConfirmProvider>;
}
