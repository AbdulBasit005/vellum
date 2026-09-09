import { getLibraryTemplate, type LibraryKey } from "@/features/templates/library";

const DEMO = {
  "{{company.name}}": "Northwind Studio",
  "{{company.address}}": "18 Binder Lane, Portland",
  "{{company.email}}": "studio@northwind.example",
  "{{company.phone}}": "(503) 555-0142",
  "{{company.website}}": "northwind.example",
  "{{client.company}}": "Harbor & Co.",
  "{{client.name}}": "Elena Voss",
  "{{client.address}}": "440 Market Street, Seattle",
  "{{client.email}}": "elena@harbor.example",
  "{{client.phone}}": "(206) 555-0198",
  "{{contract.startDate}}": "1 September 2026",
  "{{contract.endDate}}": "28 February 2027",
  "{{contract.value}}": "$3,250",
  "{{contract.paymentTerms}}": "Net 15 from invoice date",
  "{{duration}}": "Six months",
  "{{renewal}}": "Does not automatically renew",
  "{{jurisdiction}}": "the Provider's principal place of business",
  "{{provider.signerName}}": "Jonah Hale",
  "{{provider.signerRole}}": "Principal",
  "{{client.signerName}}": "Elena Voss",
  "{{client.signerRole}}": "Director",
} as const;

const DEMO_SERVICES = `| Service | Description | Quantity | Rate | Total |
| --- | --- | ---: | ---: | ---: |
| Social media management | Monthly planning and posting | 1 | $1,500 | $1,500 |
| Content creation | Articles and short-form assets | 1 | $1,000 | $1,000 |
| SEO | Technical and on-page work | 1 | $750 | $750 |`;

export function demoFilledTemplate(key: LibraryKey = "marketing-services") {
  const template = getLibraryTemplate(key);
  let body = template.body.replaceAll("{{services.table}}", DEMO_SERVICES);
  for (const [token, value] of Object.entries(DEMO)) {
    body = body.replaceAll(token, value);
  }
  return {
    title: template.name,
    body,
    organizationName: "Northwind Studio",
    brandColor: "#2A4638",
    clientName: "Elena Voss",
    clientCompany: "Harbor & Co.",
    contactLines: ["studio@northwind.example", "northwind.example"],
  };
}

export function demoMarketingAgreement() {
  return demoFilledTemplate("marketing-services");
}
