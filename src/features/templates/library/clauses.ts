import type { CatalogClause } from "@/features/templates/library/types";

function clause(key: string, title: string, body: string, isRequired = true): CatalogClause {
  return { key, title, body, isRequired };
}

export const SHARED_CLAUSES = {
  services: clause(
    "services",
    "Services",
    "Provider will perform the services described in this agreement and in any attached schedule. Work outside that description requires a written change agreed by both parties before it is billed.",
  ),
  deliverables: clause(
    "deliverables",
    "Deliverables",
    "Deliverables are the work product listed in the services schedule. Provider will deliver them in a commercially reasonable form unless the schedule states a specific format or medium.",
  ),
  clientResponsibilities: clause(
    "client-responsibilities",
    "Client responsibilities",
    "Client will provide timely access to people, systems, materials, and decisions reasonably required for Provider to perform. Delay caused by missing Client input may extend dates and may be billed at Provider's then-current rates.",
  ),
  fees: clause(
    "fees",
    "Fees",
    "Client will pay the fees set out in the services schedule and any approved extras. Unless stated otherwise, fees exclude taxes. Client remains responsible for applicable taxes.",
  ),
  payment: clause(
    "payment",
    "Payment terms",
    "Invoices are due according to the payment terms stated in this agreement. Late amounts may accrue interest at 1.5% per month or the maximum allowed by law, whichever is less. Provider may pause work if an invoice remains unpaid after written notice.",
  ),
  expenses: clause(
    "expenses",
    "Expenses",
    "Pre-approved out-of-pocket expenses are billed at cost. Provider will not incur an expense above a reasonable ordinary amount without Client's prior written approval, except in an emergency to protect the work.",
  ),
  term: clause(
    "term",
    "Contract term",
    "This agreement starts on the start date and continues until the end date, completion of the services, or earlier termination under this agreement.",
  ),
  renewal: clause(
    "renewal",
    "Renewal",
    "If a renewal term is stated in this agreement, the agreement renews for that term unless either party gives written notice of non-renewal at least 30 days before the then-current term ends.",
    false,
  ),
  cancellation: clause(
    "cancellation",
    "Cancellation and termination",
    "Either party may terminate for convenience with 14 days' written notice, unless a longer notice is stated in the schedule. Either party may terminate immediately if the other materially breaches and does not cure within 10 days after written notice. Client will pay for work performed and approved expenses through the effective termination date.",
  ),
  revisions: clause(
    "revisions",
    "Revisions",
    "The services schedule includes a reasonable number of revision rounds. Additional rounds, or changes that alter approved scope, are billed as extra services at Provider's then-current rates.",
    false,
  ),
  intellectualProperty: clause(
    "intellectual-property",
    "Intellectual property",
    "Upon full payment, Provider assigns to Client the deliverables created specifically for Client under this agreement, excluding Provider tools, templates, libraries, and know-how. Provider retains ownership of those pre-existing materials and grants Client a non-exclusive license to use them solely as embodied in the paid deliverables.",
  ),
  confidentiality: clause(
    "confidentiality",
    "Confidentiality",
    "Each party will keep the other's non-public business, technical, and client information confidential and use it only to perform this agreement. This duty does not apply to information that is public, independently developed, or required to be disclosed by law (with notice where legally permitted).",
  ),
  clientMaterials: clause(
    "client-materials",
    "Client materials",
    "Client grants Provider a limited license to use Client materials solely to perform the services. Client represents that it has the rights needed to provide those materials. Provider will not acquire ownership of Client materials.",
  ),
  portfolioRights: clause(
    "portfolio-rights",
    "Portfolio rights",
    "Provider may display non-confidential finished work and Client's name in its portfolio, website, and proposals, unless Client notifies Provider in writing that a specific engagement must remain unpublished.",
    false,
  ),
  independentContractor: clause(
    "independent-contractor",
    "Independent contractor",
    "Provider is an independent contractor, not an employee, partner, or agent of Client. Provider controls the manner of work, provides its own equipment except as agreed, and is responsible for its own taxes and benefits.",
  ),
  liability: clause(
    "liability",
    "Limitation of liability",
    "Neither party is liable for indirect, incidental, special, or consequential damages. Except for a party's fraud, willful misconduct, or confidentiality or IP infringement obligations, each party's total liability under this agreement is limited to the fees paid by Client to Provider under this agreement in the 12 months before the claim.",
  ),
  indemnification: clause(
    "indemnification",
    "Indemnification",
    "Client will defend and indemnify Provider against third-party claims arising from Client materials, Client instructions, or Client's misuse of deliverables. Provider will defend and indemnify Client against third-party claims that unmodified deliverables created by Provider infringe a third party's IP, except to the extent the claim arises from Client materials or Client-required specifications.",
  ),
  disputeResolution: clause(
    "dispute-resolution",
    "Dispute resolution",
    "The parties will first attempt to resolve disputes through good-faith discussion. If a dispute remains unresolved after 30 days, either party may pursue remedies in the courts of the governing jurisdiction stated in this agreement, unless the parties agree in writing to mediation or arbitration.",
  ),
  governingLaw: clause(
    "governing-law",
    "Governing law",
    "This agreement is governed by the laws of the jurisdiction stated herein, without regard to conflict-of-law rules. The parties submit to the exclusive jurisdiction of the courts in that place, except for applications for injunctive relief.",
  ),
  forceMajeure: clause(
    "force-majeure",
    "Force majeure",
    "A party is not liable for delay or failure caused by events beyond its reasonable control, including outage, labor dispute, epidemic, or government action. The affected party will notify the other promptly and resume performance when reasonably possible.",
  ),
  entireAgreement: clause(
    "entire-agreement",
    "Entire agreement",
    "This agreement, including its schedules, is the entire agreement on its subject and supersedes prior discussions. It may be signed in counterparts, including electronic signature, each of which is deemed an original.",
  ),
  amendments: clause(
    "amendments",
    "Amendments",
    "Changes must be in a written instrument signed or clearly accepted in writing by both parties. Email confirmation of a scoped change is sufficient if it identifies the change and the fee impact.",
  ),
  notices: clause(
    "notices",
    "Notices",
    "Notices under this agreement are effective when sent to the email addresses on record for each party, or to an updated address given in writing. Notices of termination or dispute should also be copied to any legal contact the receiving party has designated.",
  ),
  severability: clause(
    "severability",
    "Severability",
    "If a provision is held unenforceable, the remainder stays in effect and the invalid provision is modified to the minimum extent needed to make it valid.",
  ),
} as const;

export const COMMERCIAL_CLAUSE_KEYS: Array<keyof typeof SHARED_CLAUSES> = [
  "services",
  "deliverables",
  "clientResponsibilities",
  "fees",
  "payment",
  "expenses",
  "term",
  "renewal",
  "cancellation",
  "revisions",
  "intellectualProperty",
  "confidentiality",
  "clientMaterials",
  "portfolioRights",
  "independentContractor",
  "liability",
  "indemnification",
  "disputeResolution",
  "governingLaw",
  "forceMajeure",
  "entireAgreement",
  "amendments",
  "notices",
  "severability",
];

export const NDA_CLAUSE_KEYS: Array<keyof typeof SHARED_CLAUSES> = [
  "confidentiality",
  "clientMaterials",
  "term",
  "cancellation",
  "liability",
  "disputeResolution",
  "governingLaw",
  "forceMajeure",
  "entireAgreement",
  "amendments",
  "notices",
  "severability",
];

export function clausesFor(keys: Array<keyof typeof SHARED_CLAUSES>): CatalogClause[] {
  return keys.map((key) => SHARED_CLAUSES[key]);
}
