import { describe, expect, it } from "vitest";
import { normalizeImageContentType } from "@/features/organization/image-type";

describe("normalizeImageContentType", () => {
  it("accepts Windows JPEG aliases and empty types when the filename is a jpeg", () => {
    expect(normalizeImageContentType("image/jpg", "logo.jpg")).toBe("image/jpeg");
    expect(normalizeImageContentType("", "brand.PNG")).toBe("image/png");
    expect(normalizeImageContentType("application/octet-stream", "texture.webp")).toBe("image/webp");
    expect(normalizeImageContentType("text/plain", "notes.txt")).toBeNull();
  });
});
