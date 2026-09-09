import type { Metadata } from "next";
import { DomainEmptyPage } from "@/features/workspace/domain-empty-page";

export const metadata: Metadata = { title: "Documents" };

export default function DocumentsPage() {
  return <DomainEmptyPage path="/documents" />;
}
