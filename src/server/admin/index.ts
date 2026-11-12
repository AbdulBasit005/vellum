export {
  requirePlatformAdmin,
  requirePlatformAdminPage,
  getPlatformAdmin,
  hasFreshStepUp,
  markStepUpVerified,
  setAdminSessionCookie,
  clearAdminSessionCookie,
  revokeAdminSessionByToken,
  createAdminSession,
  type PlatformAdminContext,
} from "@/server/admin/session";
export { writeAdminAuditLog } from "@/server/admin/audit";
export { authenticatePlatformAdmin } from "@/server/admin/auth";
export {
  adminHostGateResponse,
  adminHostRootRedirect,
  adminHostConfigured,
  isAdminHostRequest,
  isAdminPath,
  isIpAllowed,
  isSingleHostAdminMode,
  parseAllowedIps,
} from "@/server/admin/host";

export { assertAdminProductionConfig } from "@/server/admin/config";
export { consumeAdminSignInAttempt, consumeAdminMfaAttempt, hitAdminRateLimit } from "@/server/admin/rate-limit";
export { provisionPlatformAdmin } from "@/server/admin/provision";
