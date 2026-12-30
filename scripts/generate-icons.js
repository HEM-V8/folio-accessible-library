import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BUILD_DIR = path.join(ROOT, 'build')
const SOURCE_ICON = path.join(BUILD_DIR, 'icon.png')
const ICO_PATH = path.join(BUILD_DIR, 'icon.ico')
const ICNS_PATH = path.join(BUILD_DIR, 'icon.icns')
const ICON_SIZE = 512
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]
const ICNS_CHUNKS = [
  ['icp4', 16],
  ['icp5', 32],
  ['icp6', 64],
  ['ic07', 128],
  ['ic08', 256],
  ['ic09', 512],
  ['ic10', 1024],
  ['ic11', 32],
  ['ic12', 64],
  ['ic13', 256],
  ['ic14', 512],
]

const BOOK_PATH =
  'M120 125.8 C208.2 101 256 151.1 256 147.7 C256 151.1 303.8 101 392 125.8 V297.4 C298.5 276.7 256 326.1 256 321.5 C256 326.1 213.5 276.7 120 297.4 Z'

const BOOK_LINES = `
        <path d="M152 176 Q190 165 227 186" />
        <path d="M152 214 Q190 203 227 224" />
        <path d="M152 252 Q186 242 221 258" />
        <g transform="translate(512 0) scale(-1 1)">
          <path d="M152 176 Q190 165 227 186" />
          <path d="M152 214 Q190 203 227 224" />
          <path d="M152 252 Q186 242 221 258" />
        </g>`

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="icon-bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#166478" />
      <stop offset="1" stop-color="#0B3B48" />
    </linearGradient>
    <clipPath id="squircle-clip">
      <rect x="16" y="16" width="480" height="480" rx="116" />
    </clipPath>
    <mask id="book-cutout" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
      <path d="${BOOK_PATH}" fill="#FFFFFF" />
      <g fill="none" stroke="#000000" stroke-width="14" stroke-linecap="round">${BOOK_LINES}
      </g>
    </mask>
    <filter id="emblem-shadow" x="-15%" y="-15%" width="130%" height="140%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="7" result="blur" />
      <feOffset in="blur" dx="0" dy="6" result="offset" />
      <feFlood flood-color="#021A22" flood-opacity="0.32" result="shadow-color" />
      <feComposite in="shadow-color" in2="offset" operator="in" result="shadow" />
      <feMerge>
        <feMergeNode in="shadow" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <g clip-path="url(#squircle-clip)">
    <rect x="16" y="16" width="480" height="480" fill="url(#icon-bg)" />
    <path d="M16 16 H496 V206 C390 260 122 260 16 206 Z" fill="#FFFFFF" fill-opacity="0.10" />
    <rect x="17" y="17" width="478" height="478" rx="115" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="1.5" />
    <g filter="url(#emblem-shadow)">
      <path d="${BOOK_PATH}" fill="#FBFBF9" mask="url(#book-cutout)" />
      <rect x="152" y="348" width="208" height="16" rx="8" fill="#FBFBF9" />
      <rect x="184" y="378" width="144" height="16" rx="8" fill="#FBFBF9" />
    </g>
  </g>
</svg>`

async function renderSourceIcon() {
  return sharp(Buffer.from(ICON_SVG))
    .resize(ICON_SIZE, ICON_SIZE)
    .png({ compressionLevel: 9 })
    .toBuffer()
}

async function resizeToPng(source, size) {
  return sharp(source)
    .resize(size, size, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toBuffer()
}

async function buildIcoEntry(source, size) {
  if (size === 256) {
    return resizeToPng(source, size)
  }

  const { data, info } = await sharp(source)
    .resize(size, size, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  if (info.width !== size || info.height !== size || info.channels !== 4) {
    throw new Error(
      `Unexpected raster for ${size}px icon: ${info.width}x${info.height}, ${info.channels} channels`,
    )
  }

  const xorSize = size * size * 4
  const maskRowBytes = Math.ceil(size / 32) * 4
  const maskSize = maskRowBytes * size
  const dib = Buffer.alloc(40 + xorSize + maskSize)

  dib.writeUInt32LE(40, 0)
  dib.writeInt32LE(size, 4)
  dib.writeInt32LE(size * 2, 8)
  dib.writeUInt16LE(1, 12)
  dib.writeUInt16LE(32, 14)
  dib.writeUInt32LE(0, 16)
  dib.writeUInt32LE(xorSize + maskSize, 20)

  let pixelOffset = 40
  for (let y = size - 1; y >= 0; y -= 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4
      dib[pixelOffset] = data[index + 2]
      dib[pixelOffset + 1] = data[index + 1]
      dib[pixelOffset + 2] = data[index]
      dib[pixelOffset + 3] = data[index + 3]
      pixelOffset += 4
    }
  }

  let maskOffset = 40 + xorSize
  for (let y = size - 1; y >= 0; y -= 1) {
    const rowStart = maskOffset
    for (let x = 0; x < size; x += 1) {
      const alpha = data[(y * size + x) * 4 + 3]
      if (alpha < 128) {
        dib[rowStart + (x >> 3)] |= 0x80 >> (x & 7)
      }
    }
    maskOffset += maskRowBytes
  }

  return dib
}

async function buildIco(source) {
  const entries = []
  for (const size of ICO_SIZES) {
    entries.push({ size, data: await buildIcoEntry(source, size) })
  }

  const headerSize = 6 + entries.length * 16
  const totalSize =
    headerSize + entries.reduce((sum, entry) => sum + entry.data.length, 0)
  const ico = Buffer.alloc(totalSize)

  ico.writeUInt16LE(0, 0)
  ico.writeUInt16LE(1, 2)
  ico.writeUInt16LE(entries.length, 4)

  let entryOffset = 6
  let dataOffset = headerSize
  for (const entry of entries) {
    const dimension = entry.size === 256 ? 0 : entry.size
    ico[entryOffset] = dimension
    ico[entryOffset + 1] = dimension
    ico[entryOffset + 2] = 0
    ico[entryOffset + 3] = 0
    ico.writeUInt16LE(1, entryOffset + 4)
    ico.writeUInt16LE(32, entryOffset + 6)
    ico.writeUInt32LE(entry.data.length, entryOffset + 8)
    ico.writeUInt32LE(dataOffset, entryOffset + 12)
    entry.data.copy(ico, dataOffset)
    entryOffset += 16
    dataOffset += entry.data.length
  }

  return ico
}

async function buildIcns(source) {
  const cache = new Map()
  const chunks = []

  for (const [type, size] of ICNS_CHUNKS) {
    if (!cache.has(size)) {
      cache.set(size, await resizeToPng(source, size))
    }
    const png = cache.get(size)
    const chunkHeader = Buffer.alloc(8)
    chunkHeader.write(type, 0, 4, 'ascii')
    chunkHeader.writeUInt32BE(8 + png.length, 4)
    chunks.push(chunkHeader, png)
  }

  const totalLength =
    8 + chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const header = Buffer.alloc(8)
  header.write('icns', 0, 4, 'ascii')
  header.writeUInt32BE(totalLength, 4)
  return Buffer.concat([header, ...chunks])
}

async function main() {
  const iconPng = await renderSourceIcon()
  const metadata = await sharp(iconPng).metadata()
  const ico = await buildIco(iconPng)
  const icns = await buildIcns(iconPng)

  await mkdir(BUILD_DIR, { recursive: true })
  await Promise.all([
    writeFile(SOURCE_ICON, iconPng),
    writeFile(ICO_PATH, ico),
    writeFile(ICNS_PATH, icns),
  ])

  console.log(
    `Generated ${path.relative(ROOT, SOURCE_ICON)} (${metadata.width}x${metadata.height}px; ${iconPng.length} bytes)`,
  )
  console.log(
    `Generated ${path.relative(ROOT, ICO_PATH)} (${ICO_SIZES.join(', ')}px; ${ico.length} bytes)`,
  )
  console.log(
    `Generated ${path.relative(ROOT, ICNS_PATH)} (${ICNS_CHUNKS.length} chunks; ${icns.length} bytes)`,
  )
}

main().catch((error) => {
  console.error(`Icon generation failed: ${error.message}`)
  process.exitCode = 1
})
