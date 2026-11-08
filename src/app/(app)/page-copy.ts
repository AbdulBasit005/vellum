export const pageCopy = {
  "/dashboard": {
    title: "Dashboard",
    emptyTitle: "Your workspace is ready",
    emptyDescription:
      "Create a client, then draft a contract. Totals and attention items will appear as work starts.",
  },
  "/clients": {
    title: "Clients",
    emptyTitle: "No clients yet",
    emptyDescription: "Add the people and companies you contract with.",
  },
  "/contracts": {
    title: "Contracts",
    emptyTitle: "No contracts yet",
    emptyDescription: "Draft an agreement with a client, or generate one from a published template.",
  },
  "/templates": {
    title: "Templates",
    emptyTitle: "No templates yet",
    emptyDescription:
      "Reusable agreement text, variables, and clauses. Publishing a version never changes existing contracts.",
  },
  "/invoices": {
    title: "Invoices",
    emptyTitle: "No invoices yet",
    emptyDescription: "Create an invoice when a contract is ready to bill.",
  },
  "/quotations": {
    title: "Quotations",
    emptyTitle: "No quotations yet",
    emptyDescription: "Prepare letter-style quotations with packages, services, and terms.",
  },
  "/payments": {
    title: "Payments",
    emptyTitle: "No payments recorded",
    emptyDescription: "Record payments against invoices to keep balances accurate.",
  },
  "/employees": {
    title: "Employees",
    emptyTitle: "No employees yet",
    emptyDescription: "Keep employment records and salary slips in one organization.",
  },
  "/documents": {
    title: "Documents",
    emptyTitle: "No documents yet",
    emptyDescription: "Uploaded files stay private to this organization.",
  },
  "/activity": {
    title: "Activity",
    emptyTitle: "No activity yet",
    emptyDescription:
      "Organization events appear here as clients, contracts, templates, invoices, quotations, payments, and employees change.",
  },
  "/notifications": {
    title: "Notifications",
    emptyTitle: "No notifications yet",
    emptyDescription: "Notices appear here when contracts, invoices, and payments change.",
  },
  "/settings": {
    title: "Settings",
    emptyTitle: "More settings coming soon",
    emptyDescription: "Branding and security preferences will live here. Team members are available now.",
  },
} as const;

export type AppPath = keyof typeof pageCopy;
