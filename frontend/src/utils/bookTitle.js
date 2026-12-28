const LEGACY_UPLOAD_PREFIX_RE =
  /^\d+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i
const EBOOK_EXTENSION_RE = /\.(?:epub|pdf|mobi|azw3)$/i

export function formatBookTitle(rawTitle) {
  if (typeof rawTitle !== "string") return ""
  const trimmed = rawTitle.trim()
  if (!trimmed) return ""
  let value
  try {
    value = decodeURIComponent(trimmed)
  } catch {
    value = trimmed
  }
  return value
    .replace(LEGACY_UPLOAD_PREFIX_RE, "")
    .replace(EBOOK_EXTENSION_RE, "")
    .replace(/[-_]+/g, " ")
    .trim()
}
