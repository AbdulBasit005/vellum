import { describe, expect, it } from "vitest";
import { signatureRolesForClient } from "@/features/signatures/slots";

describe("signature slot matching", () => {
  it("fills the client box and never the provider box", () => {
    expect(
      signatureRolesForClient(
        [
          { role: "Provider", name: "Northwind" },
          { role: "Client", name: "" },
        ],
        { signerName: "Client Alpha", clientName: "Client Alpha" },
      ),
    ).toEqual(["Client"]);
  });

  it("fills an explicit signature placeholder", () => {
    expect(
      signatureRolesForClient([{ role: "Authorized signatory", name: "" }], {
        signerName: "Client Alpha",
        clientName: "Client Alpha",
      }),
    ).toEqual(["Authorized signatory"]);
  });
});
