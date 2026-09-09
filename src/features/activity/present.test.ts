import { describe, expect, it } from "vitest";
import { allowlistedMetadata, presentActivityEvent } from "@/features/activity/present";

describe("activity presentation", () => {
  it("builds a human-readable headline from actor, action, and resource", () => {
    const presented = presentActivityEvent({
      id: "evt_1",
      action: "contract.issued",
      entityType: "contract",
      entityId: "c1",
      createdAt: new Date("2026-08-23T14:02:00.000Z"),
      metadata: JSON.stringify({ number: "#VL-00031", title: "Alpha MSA" }),
      actor: { name: "Abdul" },
    });
    expect(presented.headline).toBe("Abdul issued Contract #VL-00031");
    expect(presented.href).toBe("/contracts/c1");
    expect(presented.actorName).toBe("Abdul");
  });

  it("labels portal actors as Client and hides sensitive metadata", () => {
    const presented = presentActivityEvent({
      id: "evt_2",
      action: "signature.completed",
      entityType: "contract",
      entityId: "c1",
      createdAt: new Date("2026-08-23T14:07:00.000Z"),
      metadata: JSON.stringify({
        number: "#VL-00031",
        token: "raw-portal-token",
        signedDocumentSha256: "deadbeef",
        signerEmail: "client@example.com",
        ip: "127.0.0.1",
        userAgent: "Mozilla",
      }),
      actor: null,
    });
    expect(presented.actorName).toBe("Client");
    expect(presented.headline).toBe("Client signed Contract #VL-00031");
    expect(presented.metadata.map((item) => item.key)).toEqual(["number"]);
    expect(JSON.stringify(presented.metadata)).not.toMatch(
      /token|deadbeef|client@example.com|127\.0\.0\.1|Mozilla/,
    );
  });

  it("allowlists only safe metadata keys", () => {
    const metadata = allowlistedMetadata({
      number: "INV-00042",
      totalCents: 15000,
      token: "secret",
      password: "secret",
      signedDocumentSha256: "hash",
      ip: "10.0.0.1",
    });
    expect(metadata.map((item) => item.key)).toEqual(["number", "totalCents"]);
    expect(metadata.find((item) => item.key === "totalCents")?.value).toContain("150");
  });
});
