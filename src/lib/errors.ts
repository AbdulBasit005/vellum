export function userFacingError(error: unknown, fallback: string): string {
  if (
    error instanceof Error &&
    (error.name === "AuthorizationError" ||
      error.name === "NotFoundError" ||
      error.name === "ConflictError")
  ) {
    return error.message;
  }
  return fallback;
}
