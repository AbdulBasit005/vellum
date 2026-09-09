export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.VITEST) return;

  const { assertProductionConfig } = await import("@/server/production-config");
  const { log } = await import("@/server/log");
  try {
    assertProductionConfig();
    log.info("production configuration ok");
  } catch (error) {
    log.error("production configuration invalid", {
      message: error instanceof Error ? error.message.slice(0, 200) : "unknown",
    });
    throw error;
  }
}
