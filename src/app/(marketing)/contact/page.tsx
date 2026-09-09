import { ContactForm } from "@/features/marketing/contact-form";
import { marketingMetadata } from "@/features/marketing/metadata";
import { PageIntro } from "@/features/marketing/page-intro";
import { marketingPaths } from "@/features/marketing/paths";

export const metadata = marketingMetadata(
  "Contact Vellum",
  "Reach Vellum for general questions, sales, support, or partnerships. The public form is not connected to email yet.",
  marketingPaths.contact,
);

export default function Page() {
  return (
    <>
      <PageIntro
        title="Contact"
        lede="Choose a topic and write a message. There is no public inbox wired yet, so this form will not send email."
      />
      <div className="mx-auto max-w-6xl px-4 pb-16">
        <ContactForm />
      </div>
    </>
  );
}
