import { describe, expect, it } from "vitest";
import { decryptBuffer, deriveBackupKey, encryptBuffer } from "@/server/backup/fs";

describe("backup encryption", () => {
  it("round-trips AES-256-GCM payloads", () => {
    const key = deriveBackupKey("unit-test-secret");
    const packed = encryptBuffer(Buffer.from("vellum-dump"), key);
    expect(packed.subarray(0, 4).toString("utf8")).toBe("VLM1");
    expect(decryptBuffer(packed, key).toString("utf8")).toBe("vellum-dump");
    expect(() => decryptBuffer(packed, deriveBackupKey("other"))).toThrow();
  });
});
