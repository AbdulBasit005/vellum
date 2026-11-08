"use client";

import { usePathname } from "next/navigation";
import { pageCopy, type AppPath } from "@/app/(app)/page-copy";

function titleFor(pathname: string) {
  if (pathname === "/clients/new") return "Create client";
  if (pathname.startsWith("/clients/") && pathname.endsWith("/edit")) return "Edit client";
  if (pathname.startsWith("/clients/") && pathname !== "/clients") return "Client";
  if (pathname === "/templates/new") return "Create template";
  if (pathname.startsWith("/templates/") && pathname.endsWith("/edit")) return "Edit template";
  if (pathname.startsWith("/templates/") && pathname !== "/templates") return "Template";
  if (pathname === "/contracts/new") return "Contract builder";
  if (pathname.startsWith("/contracts/") && pathname.endsWith("/document")) return "Document";
  if (pathname.startsWith("/contracts/") && pathname.endsWith("/edit")) return "Edit contract";
  if (pathname.startsWith("/contracts/") && pathname !== "/contracts") return "Contract";
  if (pathname === "/invoices/new") return "Create invoice";
  if (pathname.startsWith("/invoices/") && pathname.endsWith("/document")) return "Invoice document";
  if (pathname.startsWith("/invoices/") && pathname.endsWith("/edit")) return "Edit invoice";
  if (pathname.startsWith("/invoices/") && pathname !== "/invoices") return "Invoice";
  if (pathname === "/quotations/new") return "Create quotation";
  if (pathname.startsWith("/quotations/") && pathname.endsWith("/document")) return "Quotation document";
  if (pathname.startsWith("/quotations/") && pathname.endsWith("/edit")) return "Edit quotation";
  if (pathname.startsWith("/quotations/") && pathname !== "/quotations") return "Quotation";
  if (pathname === "/payments/new") return "Record payment";
  if (pathname.startsWith("/payments/") && pathname.endsWith("/receipt")) return "Payment receipt";
  if (pathname.startsWith("/payments/") && pathname !== "/payments") return "Payment";
  if (pathname === "/employees/new") return "Create employee";
  if (pathname.startsWith("/employees/") && pathname.endsWith("/edit")) return "Edit employee";
  if (pathname.startsWith("/employees/") && pathname.includes("/slips/new")) return "Create salary slip";
  if (pathname.startsWith("/employees/slips/") && pathname.endsWith("/document")) {
    return "Salary slip document";
  }
  if (pathname.startsWith("/employees/slips/")) return "Salary slip";
  if (pathname.startsWith("/employees/") && pathname !== "/employees") return "Employee";

  const match = (Object.keys(pageCopy) as AppPath[])
    .sort((left, right) => right.length - left.length)
    .find((path) => pathname === path || pathname.startsWith(`${path}/`));

  return match ? pageCopy[match].title : "Vellum";
}

export function PageTitle() {
  const pathname = usePathname();
  return <h1 className="min-w-0 truncate font-serif text-lg">{titleFor(pathname)}</h1>;
}
