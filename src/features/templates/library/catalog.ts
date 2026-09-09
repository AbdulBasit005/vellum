import {
  COMMERCIAL_CLAUSE_KEYS,
  NDA_CLAUSE_KEYS,
  clausesFor,
} from "@/features/templates/library/clauses";
import {
  LIBRARY_CATALOG_VERSION,
  LIBRARY_DISCLAIMER,
  type CatalogTemplate,
  type CatalogVariable,
  type LibraryKey,
} from "@/features/templates/library/types";

const STANDARD_VARIABLES: CatalogVariable[] = [
  {
    key: "services.table",
    label: "Services schedule",
    source: "CUSTOM",
    defaultValue: "| Service | Description | Quantity | Rate | Total |\n| --- | --- | ---: | ---: | ---: |\n| Professional services | As described in this agreement | 1 | — | — |",
    required: true,
  },
  {
    key: "duration",
    label: "Contract duration",
    source: "CUSTOM",
    defaultValue: "The term stated by the start and end dates",
    required: false,
  },
  {
    key: "renewal",
    label: "Renewal",
    source: "CUSTOM",
    defaultValue: "Does not automatically renew",
    required: false,
  },
  {
    key: "jurisdiction",
    label: "Governing jurisdiction",
    source: "CUSTOM",
    defaultValue: "the Provider's principal place of business",
    required: false,
  },
  {
    key: "provider.signerName",
    label: "Provider signer name",
    source: "CUSTOM",
    defaultValue: null,
    required: false,
  },
  {
    key: "provider.signerRole",
    label: "Provider signer role",
    source: "CUSTOM",
    defaultValue: null,
    required: false,
  },
  {
    key: "client.signerName",
    label: "Client signer name",
    source: "CUSTOM",
    defaultValue: null,
    required: false,
  },
  {
    key: "client.signerRole",
    label: "Client signer role",
    source: "CUSTOM",
    defaultValue: null,
    required: false,
  },
];

const NDA_VARIABLES: CatalogVariable[] = STANDARD_VARIABLES.map((variable) =>
  variable.key === "services.table"
    ? {
        ...variable,
        required: false,
        defaultValue:
          "| Item | Description | Quantity | Rate | Total |\n| --- | --- | ---: | ---: | ---: |\n| Confidentiality undertaking | Mutual non-disclosure | 1 | — | — |",
      }
    : variable,
);

function commercialBody(input: {
  agreementTitle: string;
  purpose: string;
  servicesLead: string;
  deliverablesLead: string;
}): string {
  return [
    `## Parties`,
    `This ${input.agreementTitle} (the "Agreement") is entered into as of {{contract.startDate}} (the "Effective Date") between the Provider and the Client named below.`,
    `Provider: {{company.name}}`,
    `{{company.address}}`,
    `{{company.email}} · {{company.phone}} · {{company.website}}`,
    `Client: {{client.company}}`,
    `{{client.name}}`,
    `{{client.address}}`,
    `{{client.email}} · {{client.phone}}`,
    `The Provider and the Client are each a "Party" and together the "Parties".`,
    `## Purpose`,
    input.purpose,
    `## Services`,
    input.servicesLead,
    `{{services.table}}`,
    `## Deliverables`,
    input.deliverablesLead,
    `## Fees`,
    `Professional fees under this Agreement total {{contract.value}}, in the currency shown on the services schedule, payable according to {{contract.paymentTerms}}.`,
    `## Term`,
    `This Agreement begins on {{contract.startDate}} and continues until {{contract.endDate}}, unless it ends earlier. Duration: {{duration}}. Renewal: {{renewal}}.`,
    `## Governing law`,
    `This Agreement is governed by the laws of {{jurisdiction}}.`,
    `## Signatures`,
    `By signing, each signer confirms they are authorized to bind the party they represent.`,
    `[signature:Provider]`,
    `[signature:Client]`,
    LIBRARY_DISCLAIMER,
  ].join("\n\n");
}

function define(
  partial: Omit<CatalogTemplate, "version" | "jurisdiction" | "variables" | "clauses"> & {
    variables?: CatalogVariable[];
    nda?: boolean;
  },
): CatalogTemplate {
  const { nda, variables, ...rest } = partial;
  return {
    ...rest,
    version: LIBRARY_CATALOG_VERSION,
    jurisdiction: "the Provider's principal place of business",
    variables: variables ?? STANDARD_VARIABLES,
    clauses: clausesFor(nda ? NDA_CLAUSE_KEYS : COMMERCIAL_CLAUSE_KEYS),
  };
}

const TEMPLATES: CatalogTemplate[] = [
  define({
    key: "marketing-services",
    name: "Marketing Services Agreement",
    description: "For agencies providing campaign, content, and growth work on a scoped or recurring basis.",
    category: "Marketing",
    popular: true,
    body: commercialBody({
      agreementTitle: "Marketing Services Agreement",
      purpose:
        "Client engages Provider to plan and deliver marketing services described in the schedule, which may include strategy, creative, paid media management, reporting, and related coordination.",
      servicesLead:
        "Provider will perform the marketing services listed below. Channel access, brand assets, and approval cycles are Client's responsibility unless the schedule says otherwise.",
      deliverablesLead:
        "Deliverables may include plans, copy, creative files, campaign setups, and reports identified in the schedule. Performance results are not guaranteed unless the schedule states a specific, measurable commitment.",
    }),
  }),
  define({
    key: "social-media-management",
    name: "Social Media Management Agreement",
    description: "For recurring social posting, community management, and short-form content.",
    category: "Marketing",
    popular: false,
    body: commercialBody({
      agreementTitle: "Social Media Management Agreement",
      purpose:
        "Client engages Provider to manage designated social channels, including content calendars, publishing, light community replies, and monthly reporting as listed in the schedule.",
      servicesLead:
        "Provider will deliver the posting cadence and content types in the schedule. Client remains the account owner and must supply logins, brand guidelines, and timely approvals.",
      deliverablesLead:
        "Deliverables include scheduled posts, captions, basic creative, and a periodic performance summary. Platform algorithm changes and paid reach are outside Provider's control.",
    }),
  }),
  define({
    key: "web-development",
    name: "Web Development Agreement",
    description: "For website design and build work, including milestone delivery.",
    category: "Technology",
    popular: true,
    body: commercialBody({
      agreementTitle: "Web Development Agreement",
      purpose:
        "Client engages Provider to design, develop, and deliver the website or web application described in the schedule.",
      servicesLead:
        "Provider will perform the development services and milestones listed below. Third-party licenses, hosting, and domain registration are billed separately unless included in a line item.",
      deliverablesLead:
        "Deliverables include the agreed pages, templates, or application features, plus a handoff of source or CMS access. Browser support and performance targets apply only if listed in the schedule.",
    }),
  }),
  define({
    key: "software-development",
    name: "Software Development Agreement",
    description: "For custom software, integrations, and product engineering.",
    category: "Technology",
    popular: false,
    body: commercialBody({
      agreementTitle: "Software Development Agreement",
      purpose:
        "Client engages Provider to design, build, and deliver software described in the schedule, which may include applications, APIs, or integrations.",
      servicesLead:
        "Provider will perform the engineering services listed below. Scope is limited to the features and environments named in the schedule. Change requests follow the amendment process.",
      deliverablesLead:
        "Deliverables include working software for the agreed environments, documentation reasonably required to operate it, and source access if the schedule says so. Acceptance is based on the written requirements, not unstated preferences.",
    }),
  }),
  define({
    key: "graphic-design",
    name: "Graphic Design Agreement",
    description: "For brand, print, and digital design engagements.",
    category: "Creative",
    popular: false,
    body: commercialBody({
      agreementTitle: "Graphic Design Agreement",
      purpose:
        "Client engages Provider to create graphic design work described in the schedule, which may include identity, layout, or campaign creative.",
      servicesLead:
        "Provider will produce the design items listed below. Stock assets, fonts, and print production are extra unless a line item includes them.",
      deliverablesLead:
        "Deliverables are the final approved files in the formats listed in the schedule. Working files are included only if specified. The included revision rounds apply after the first complete draft.",
    }),
  }),
  define({
    key: "photography",
    name: "Photography Agreement",
    description: "For photo shoots, usage rights, and delivery of selects.",
    category: "Creative",
    popular: false,
    body: commercialBody({
      agreementTitle: "Photography Agreement",
      purpose:
        "Client engages Provider to photograph the subjects, locations, and usages described in the schedule.",
      servicesLead:
        "Provider will perform the shoot and post-production listed below. Permits, talent, styling, and location fees are Client's cost unless included as a line item.",
      deliverablesLead:
        "Deliverables are the agreed number of edited selects in the stated resolution. Raw files are not included unless the schedule says so. Usage is limited to the media, territory, and term in the schedule.",
    }),
  }),
  define({
    key: "video-production",
    name: "Video Production Agreement",
    description: "For video production, editing, and licensed delivery.",
    category: "Creative",
    popular: false,
    body: commercialBody({
      agreementTitle: "Video Production Agreement",
      purpose:
        "Client engages Provider to produce video content described in the schedule, which may include pre-production, production, and post-production.",
      servicesLead:
        "Provider will deliver the production services listed below. Talent, locations, music licenses, and paid media are extra unless included.",
      deliverablesLead:
        "Deliverables are the finished cut(s) in the formats listed in the schedule. Project files and unused footage are included only if specified. Revisions follow the rounds in the schedule after picture lock of the first cut.",
    }),
  }),
  define({
    key: "consulting",
    name: "Consulting Agreement",
    description: "For advisory work billed hourly, daily, or as a defined engagement.",
    category: "Consulting",
    popular: true,
    body: commercialBody({
      agreementTitle: "Consulting Agreement",
      purpose:
        "Client engages Provider to provide professional consulting described in the schedule. Provider advises; Client remains responsible for its business decisions.",
      servicesLead:
        "Provider will supply the consulting time, workshops, or workstreams listed below. Hours in excess of a stated cap require written approval.",
      deliverablesLead:
        "Deliverables may include recommendations, decks, or working sessions. Implementation by Client's staff or other vendors is outside this Agreement unless listed.",
    }),
  }),
  define({
    key: "freelance-services",
    name: "Freelance Services Agreement",
    description: "A general services agreement for independent freelance work.",
    category: "Professional Services",
    popular: false,
    body: commercialBody({
      agreementTitle: "Freelance Services Agreement",
      purpose:
        "Client engages Provider as an independent freelancer to perform the professional services described in the schedule.",
      servicesLead:
        "Provider will perform the freelance services listed below. Provider may use subcontractors who are bound to equivalent confidentiality duties, and remains responsible for their work.",
      deliverablesLead:
        "Deliverables are the work product named in the schedule. Client's use is limited to the purpose of this engagement unless a broader license is stated.",
    }),
  }),
  define({
    key: "it-services",
    name: "IT Services Agreement",
    description: "For IT support, systems work, and technical services.",
    category: "Technology",
    popular: false,
    body: commercialBody({
      agreementTitle: "IT Services Agreement",
      purpose:
        "Client engages Provider to deliver information-technology services described in the schedule, which may include support, administration, or project work.",
      servicesLead:
        "Provider will perform the IT services listed below during the hours stated in the schedule. Emergency after-hours work is billed as extra unless a retainer covers it.",
      deliverablesLead:
        "Deliverables include completed tickets, configurations, or project outputs listed in the schedule. Provider does not warrant uninterrupted operation of third-party systems.",
    }),
  }),
  define({
    key: "maintenance-support",
    name: "Maintenance & Support Agreement",
    description: "For ongoing maintenance, monitoring, and support retainers.",
    category: "Technology",
    popular: false,
    body: commercialBody({
      agreementTitle: "Maintenance and Support Agreement",
      purpose:
        "Client engages Provider to maintain and support the systems described in the schedule for the term of this Agreement.",
      servicesLead:
        "Provider will provide the support hours, response targets, and maintenance tasks listed below. Unused hours do not roll over unless the schedule says they do.",
      deliverablesLead:
        "Deliverables include support logs, patches, and periodic status notes. New feature development is out of scope unless added as a line item.",
    }),
  }),
  define({
    key: "nda",
    name: "Non-Disclosure Agreement",
    description: "A mutual confidentiality agreement for discussions and shared materials.",
    category: "Professional Services",
    popular: true,
    nda: true,
    variables: NDA_VARIABLES,
    body: [
      `## Parties`,
      `This Non-Disclosure Agreement (the "Agreement") is entered into as of {{contract.startDate}} between {{company.name}} ("Provider"), of {{company.address}}, {{company.email}}, and {{client.company}} {{client.name}} ("Client"), of {{client.address}}, {{client.email}}.`,
      `## Purpose`,
      `The parties wish to explore or perform a business relationship and may share confidential information for that limited purpose.`,
      `## Scope of confidential information`,
      `Confidential information includes non-public business, technical, financial, and customer information disclosed by either party, whether marked confidential or that a reasonable person would treat as confidential. The schedule below may list the engagement context.`,
      `{{services.table}}`,
      `## Term`,
      `Confidentiality obligations begin on {{contract.startDate}} and continue for {{duration}}, including after this Agreement ends, unless a longer period is required by law for trade secrets.`,
      `## Governing law`,
      `This Agreement is governed by the laws of {{jurisdiction}}.`,
      `## Signatures`,
      `By signing, each signer confirms they are authorized to bind the party they represent.`,
      `[signature:Provider]`,
      `[signature:Client]`,
      LIBRARY_DISCLAIMER,
    ].join("\n\n"),
  }),
  define({
    key: "independent-contractor",
    name: "Independent Contractor Agreement",
    description: "For engaging a contractor without creating employment.",
    category: "Professional Services",
    popular: false,
    body: commercialBody({
      agreementTitle: "Independent Contractor Agreement",
      purpose:
        "Client engages Provider as an independent contractor to perform the services described in the schedule. This Agreement does not create employment, partnership, or agency.",
      servicesLead:
        "Provider will perform the contractor services listed below, using Provider's own methods, hours, and equipment except as the schedule requires.",
      deliverablesLead:
        "Deliverables are the work product named in the schedule. Provider may provide similar services to others so long as Client confidential information is protected.",
    }),
  }),
  define({
    key: "retainer",
    name: "Retainer Agreement",
    description: "For prepaid or monthly retained professional services.",
    category: "Consulting",
    popular: false,
    body: commercialBody({
      agreementTitle: "Retainer Agreement",
      purpose:
        "Client retains Provider for ongoing professional services described in the schedule, in exchange for the retainer fees stated there.",
      servicesLead:
        "Provider will make the retained capacity listed below available during the term. Work beyond the retainer is billed extra at the rates in the schedule after Client approval.",
      deliverablesLead:
        "Deliverables are the retained hours or named workstreams. Unused retainer capacity expires at period end unless the schedule provides a carry-over.",
    }),
  }),
];

const BY_KEY = new Map(TEMPLATES.map((item) => [item.key, item]));

export function listLibraryTemplates(): CatalogTemplate[] {
  return TEMPLATES;
}

export function listPopularLibraryTemplates(): CatalogTemplate[] {
  return TEMPLATES.filter((item) => item.popular);
}

export function getLibraryTemplate(key: LibraryKey): CatalogTemplate {
  const found = BY_KEY.get(key);
  if (!found) {
    throw new Error("Unknown library template.");
  }
  return found;
}

export function searchLibraryTemplates(query: string, category?: string | null): CatalogTemplate[] {
  const q = query.trim().toLowerCase();
  return TEMPLATES.filter((item) => {
    if (category && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.key.includes(q)
    );
  });
}
