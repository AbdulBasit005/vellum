import { afterEach, describe, expect, it } from "vitest";
import {
  adminHostGateResponse,
  adminHostRootRedirect,
  isAdminHostRequest,
  isAdminPath,
  isIpAllowed,
  normalizeHostHeader,
  parseAllowedIps,
} from "@/server/admin/host";

afterEach(() => {
  delete process.env.ADMIN_HOST;
  delete process.env.ADMIN_ALLOWED_IPS;
  delete process.env.ADMIN_SINGLE_HOST;
  delete process.env.APP_ORIGIN;
});

describe("admin host isolation", () => {
  it("normalizes host headers with ports", () => {
    expect(normalizeHostHeader("Admin.Example.com:443")).toBe("admin.example.com");
  });

  it("treats unset ADMIN_HOST as non-admin host", () => {
    delete process.env.ADMIN_HOST;
    expect(isAdminHostRequest("admin.localhost")).toBe(false);
    expect(adminHostGateResponse("localhost", "/admin")?.status).toBe(404);
    expect(adminHostGateResponse("localhost", "/dashboard")).toBeNull();
  });

  it("404s admin paths off the admin host and customer paths on it", () => {
    process.env.ADMIN_HOST = "admin.example.com";
    delete process.env.ADMIN_SINGLE_HOST;
    delete process.env.APP_ORIGIN;
    expect(isAdminHostRequest("admin.example.com")).toBe(true);
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/api/admin/session")).toBe(true);
    expect(adminHostGateResponse("app.example.com", "/admin")?.status).toBe(404);
    expect(adminHostGateResponse("admin.example.com", "/dashboard")?.status).toBe(404);
    expect(adminHostGateResponse("admin.example.com", "/admin")).toBeNull();
    expect(adminHostGateResponse("admin.example.com", "/api/admin/session")).toBeNull();
  });

  it("skips isolation in single-host mode (Vercel one domain)", () => {
    process.env.ADMIN_HOST = "vellum.vercel.app";
    process.env.APP_ORIGIN = "https://vellum.vercel.app";
    expect(adminHostGateResponse("vellum.vercel.app", "/admin")).toBeNull();
    expect(adminHostGateResponse("vellum.vercel.app", "/dashboard")).toBeNull();
  });

  it("redirects admin host root to /admin; blocks cross-host surfaces", () => {
    process.env.ADMIN_HOST = "admin.nexelix.co";
    delete process.env.ADMIN_SINGLE_HOST;
    delete process.env.APP_ORIGIN;
    // Even if requestUrl claims the customer origin, Location must stay on ADMIN_HOST.
    const redirect = adminHostRootRedirect(
      "admin.nexelix.co",
      "/",
      "https://vellum.nexelix.co/",
    );
    expect(redirect?.status).toBe(307);
    expect(redirect?.headers.get("location")).toBe("https://admin.nexelix.co/admin");
    expect(adminHostGateResponse("admin.nexelix.co", "/admin")).toBeNull();
    expect(adminHostGateResponse("admin.nexelix.co", "/dashboard")?.status).toBe(404);
    expect(adminHostGateResponse("vellum.nexelix.co", "/admin")?.status).toBe(404);
  });

  it("enforces optional IP allowlist", () => {
    expect(isIpAllowed("1.2.3.4", null)).toBe(true);
    process.env.ADMIN_ALLOWED_IPS = "1.2.3.4, 5.6.7.8";
    const list = parseAllowedIps();
    expect(isIpAllowed("1.2.3.4", list)).toBe(true);
    expect(isIpAllowed("9.9.9.9", list)).toBe(false);
    expect(isIpAllowed("unknown", list)).toBe(false);
  });
});
