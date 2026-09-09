import { describe, expect, it } from "vitest";
import { cookieLooksLikeAuthSession } from "@/features/marketing/session-cookie";

describe("marketing session cookie detection", () => {
  it("recognizes Auth.js session cookies including chunked names", () => {
    expect(cookieLooksLikeAuthSession("authjs.session-token")).toBe(true);
    expect(cookieLooksLikeAuthSession("__Secure-authjs.session-token")).toBe(true);
    expect(cookieLooksLikeAuthSession("authjs.session-token.0")).toBe(true);
    expect(cookieLooksLikeAuthSession("next-auth.session-token")).toBe(false);
    expect(cookieLooksLikeAuthSession("csrf")).toBe(false);
  });
});
