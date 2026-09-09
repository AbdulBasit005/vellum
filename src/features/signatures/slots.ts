import { namesMatch } from "@/features/signatures/schema";

export type SignatureSlot = { role: string; name: string };

export function signatureRolesForClient(
  slots: SignatureSlot[],
  input: { signerName: string; clientName: string },
) {
  const isProvider = (role: string) => role.toLocaleLowerCase("en").includes("provider");

  const matched = slots.filter((slot) => {
    const role = slot.role.toLocaleLowerCase("en");
    if (isProvider(slot.role)) return false;
    return (
      namesMatch(slot.role, input.signerName) ||
      namesMatch(slot.role, input.clientName) ||
      role.includes("client") ||
      role === "signature" ||
      role.includes("signatory") ||
      role.includes("authorized")
    );
  });
  if (matched.length > 0) return matched.map((slot) => slot.role);

  const notProvider = slots.filter((slot) => !isProvider(slot.role));
  if (notProvider.length === 1) return [notProvider[0].role];
  if (slots.length === 1 && !isProvider(slots[0].role)) return [slots[0].role];
  return [];
}
