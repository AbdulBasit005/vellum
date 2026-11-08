const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

const TYPE_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
};

const TYPE_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function normalizeImageContentType(contentType: string | null | undefined, fileName?: string | null) {
  const raw = (contentType ?? "").trim().toLowerCase();
  const aliased = TYPE_ALIASES[raw] ?? raw;
  if (IMAGE_TYPES.has(aliased)) return aliased;
  const ext = fileName?.split(".").pop()?.toLowerCase();
  if (ext && TYPE_BY_EXT[ext]) return TYPE_BY_EXT[ext];
  return null;
}

export function isAllowedBrandImageType(contentType: string | null | undefined, fileName?: string | null) {
  return Boolean(normalizeImageContentType(contentType, fileName));
}
