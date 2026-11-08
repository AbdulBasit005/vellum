"use client";

import { useActionState, useEffect } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  updateBrandingAction,
  updateOrganizationSettingsAction,
  type OrgFormState,
} from "@/features/organization/actions";
import { ORG_CURRENCIES, type OrganizationSettingsInput } from "@/features/organization/schema";
import { focusFirstInvalidField } from "@/lib/focus-invalid";

const initial: OrgFormState = {};

export function OrganizationSettingsForm({ values }: { values: OrganizationSettingsInput }) {
  const [state, action, pending] = useActionState(updateOrganizationSettingsAction, initial);
  useEffect(() => {
    if (state.fieldErrors) focusFirstInvalidField(state.fieldErrors);
  }, [state.fieldErrors]);

  return (
    <form action={action} className="grid max-w-2xl gap-4" noValidate>
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      {state.message ? <Alert tone="success" title={state.message} /> : null}
      <Field id="name" label="Organization name" error={state.fieldErrors?.name}>
        <Input id="name" name="name" required maxLength={80} defaultValue={values.name} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="website" label="Website" error={state.fieldErrors?.website}>
          <Input id="website" name="website" type="url" defaultValue={values.website ?? ""} placeholder="https://" />
        </Field>
        <Field id="contactEmail" label="Contact email" error={state.fieldErrors?.contactEmail}>
          <Input id="contactEmail" name="contactEmail" type="email" defaultValue={values.contactEmail ?? ""} />
        </Field>
        <Field id="phone" label="Phone" error={state.fieldErrors?.phone}>
          <Input id="phone" name="phone" defaultValue={values.phone ?? ""} />
        </Field>
        <Field id="defaultCurrency" label="Default currency" error={state.fieldErrors?.defaultCurrency}>
          <Select id="defaultCurrency" name="defaultCurrency" defaultValue={values.defaultCurrency}>
            {ORG_CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field id="addressLine1" label="Address line 1" error={state.fieldErrors?.addressLine1}>
        <Input id="addressLine1" name="addressLine1" defaultValue={values.addressLine1 ?? ""} />
      </Field>
      <Field id="addressLine2" label="Address line 2" error={state.fieldErrors?.addressLine2}>
        <Input id="addressLine2" name="addressLine2" defaultValue={values.addressLine2 ?? ""} />
      </Field>
      <div className="grid gap-4 md:grid-cols-3">
        <Field id="city" label="City" error={state.fieldErrors?.city}>
          <Input id="city" name="city" defaultValue={values.city ?? ""} />
        </Field>
        <Field id="region" label="Region / state" error={state.fieldErrors?.region}>
          <Input id="region" name="region" defaultValue={values.region ?? ""} />
        </Field>
        <Field id="postalCode" label="Postal code" error={state.fieldErrors?.postalCode}>
          <Input id="postalCode" name="postalCode" defaultValue={values.postalCode ?? ""} />
        </Field>
      </div>
      <Field id="country" label="Country" error={state.fieldErrors?.country}>
        <Input id="country" name="country" defaultValue={values.country ?? ""} />
      </Field>
      <Field id="timezone" label="Timezone" error={state.fieldErrors?.timezone} hint="IANA timezone, e.g. America/New_York or UTC.">
        <Input id="timezone" name="timezone" required defaultValue={values.timezone} />
      </Field>
      <Field id="defaultPaymentTerms" label="Default payment terms" error={state.fieldErrors?.defaultPaymentTerms}>
        <Textarea id="defaultPaymentTerms" name="defaultPaymentTerms" rows={3} defaultValue={values.defaultPaymentTerms ?? ""} />
      </Field>
      <Button type="submit" pending={pending}>
        Save organization
      </Button>
    </form>
  );
}

export function BrandingForm({
  brandColor,
  hasLogo,
  hasTexture,
  logoDataUrl,
  textureDataUrl,
}: {
  brandColor: string | null;
  hasLogo: boolean;
  hasTexture: boolean;
  logoDataUrl?: string | null;
  textureDataUrl?: string | null;
}) {
  const [state, action, pending] = useActionState(updateBrandingAction, initial);
  useEffect(() => {
    if (state.fieldErrors) focusFirstInvalidField(state.fieldErrors);
  }, [state.fieldErrors]);

  return (
    <form action={action} encType="multipart/form-data" className="grid max-w-xl gap-4" noValidate>
      {state.error ? <Alert tone="danger" title={state.error} /> : null}
      {state.message ? <Alert tone="success" title={state.message} /> : null}
      <Field id="brandColor" label="Brand color" error={state.fieldErrors?.brandColor} hint="Hex color used on PDFs and the client portal, e.g. #2A4638.">
        <Input id="brandColor" name="brandColor" defaultValue={brandColor ?? "#2A4638"} placeholder="#2A4638" />
      </Field>
      <Field id="logo" label="Logo" hint="PNG, JPEG, or WebP up to 512 KB. Applied to future PDF and portal renders only.">
        <Input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp" />
      </Field>
      {logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoDataUrl} alt="Current organization logo" className="h-12 w-auto max-w-40 object-contain" />
      ) : null}
      {hasLogo ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="removeLogo" value="1" />
          Remove current logo
        </label>
      ) : null}
      <Field
        id="texture"
        label="Background texture"
        hint="Paper, linen, or similar image. PNG, JPEG, or WebP up to 1 MB. Drawn at low opacity behind future contract, invoice, and receipt PDFs. Signed PDFs already stored are never rewritten."
      >
        <Input id="texture" name="texture" type="file" accept="image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp" />
      </Field>
      {textureDataUrl ? (
        <p className="text-sm text-ink-muted">A background texture is saved for this organization.</p>
      ) : null}
      {hasTexture ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="removeTexture" value="1" />
          Remove current texture
        </label>
      ) : null}
      <Button type="submit" pending={pending}>
        Save branding
      </Button>
    </form>
  );
}
