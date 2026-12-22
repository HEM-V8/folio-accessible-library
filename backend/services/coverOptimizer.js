import sharp from 'sharp'

export const COVER_MAX_WIDTH = 400
export const COVER_WEBP_QUALITY = 80

export const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

function normalizeMimeType(mimeType) {
  return String(mimeType || '')
    .toLowerCase()
    .split(';')[0]
    .trim()
}

function looksLikeSvg(buffer) {
  const head = buffer.subarray(0, 512).toString('utf8').trimStart().toLowerCase()
  return head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))
}

export function sniffImageExt(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) return null
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg'
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png'
  }
  if (buffer.length >= 3 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
    return 'gif'
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp'
  }
  if (looksLikeSvg(buffer)) return 'svg'
  return null
}

export function coverExtension(buffer, mimeType) {
  return sniffImageExt(buffer) || MIME_TO_EXT[normalizeMimeType(mimeType)] || 'jpg'
}

export async function prepareCoverBuffer({ buffer, mimeType }) {
  const source = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || [])
  if (!source.length) return null
  const ext = coverExtension(source, mimeType)
  if (ext === 'svg') return { buffer: source, ext }
  try {
    const optimized = await sharp(source)
      .rotate()
      .resize({ width: COVER_MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: COVER_WEBP_QUALITY })
      .toBuffer()
    return { buffer: optimized, ext: 'webp' }
  } catch {
    return { buffer: source, ext }
  }
}
