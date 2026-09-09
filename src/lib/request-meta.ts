export function requestMetadata(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for");
  const ipAddress =
    forwarded?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    null;
  const userAgent = headers.get("user-agent")?.trim().slice(0, 500) || null;
  return { ipAddress, userAgent };
}
