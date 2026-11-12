import { afterEach, describe, expect, it } from "vitest";
import { assertAdminProductionConfig } from "@/server/admin/config";

afterEach(() => {
  delete process.env.ADMIN_HOST;
  delete process.env.ADMIN_SESSION_SECRET;
  delete process.env.ADMIN_TOTP_ENCRYPTION_KEY;
  delete process.env.ADMIN_ALLOWED_IPS;
});

describe("assertAdminProductionConfig", () => {
  it("is a no-op outside production", () => {
    expect(() => assertAdminProductionConfig()).not.toThrow();
  });

  it("allows production boot without ADMIN_HOST; requires secrets when host is set", () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    expect(() => assertAdminProductionConfig()).not.toThrow();

    process.env.ADMIN_HOST = "admin.example.com";
    expect(() => assertAdminProductionConfig()).toThrow(/ADMIN_SESSION_SECRET/);

    process.env.ADMIN_SESSION_SECRET = "x".repeat(32);
    expect(() => assertAdminProductionConfig()).toThrow(/ADMIN_TOTP_ENCRYPTION_KEY/);

    process.env.ADMIN_TOTP_ENCRYPTION_KEY = "y".repeat(32);
    expect(() => assertAdminProductionConfig()).not.toThrow();

    process.env.ADMIN_ALLOWED_IPS = "";
    expect(() => assertAdminProductionConfig()).toThrow(/ADMIN_ALLOWED_IPS/);

    process.env.NODE_ENV = previous;
  });
});
