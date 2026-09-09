import { describe, expect, it } from "vitest";
import { clientInputSchema } from "@/features/clients/schema";

describe("clientInputSchema", () => {
  it("requires a name of at least two characters", () => {
    const result = clientInputSchema.safeParse({ name: "A" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = clientInputSchema.safeParse({ name: "Acme", email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("allows empty optional fields including email", () => {
    const result = clientInputSchema.safeParse({
      name: "Acme",
      company: "",
      email: "",
      phone: "",
      notes: "",
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.email).toBeUndefined();
    expect(result.data.company).toBeUndefined();
  });

  it("accepts long names and companies within limits", () => {
    const result = clientInputSchema.safeParse({
      name: "N".repeat(120),
      company: "C".repeat(200),
      phone: "+1 (415) 555-0100 ext. 88",
    });
    expect(result.success).toBe(true);
  });

  it("rejects names longer than 120 characters", () => {
    const result = clientInputSchema.safeParse({ name: "N".repeat(121) });
    expect(result.success).toBe(false);
  });
});
