import type { Photo } from '../types'

export interface ImageAnalysis {
  hash: string
  phash: string
  thumb: string
  aiImage: string
  width: number
  height: number
  type: string
}

function fallbackHash(bytes: Uint8Array): string {
  let a = 0x811c9dc5
  let b = 0x1000193
  for (let index = 0; index < bytes.length; index += 1) {
    a = Math.imul(a ^ bytes[index], 0x01000193) >>> 0
    b = Math.imul(b + bytes[index] + index, 2654435761) >>> 0
  }
  const part = (value: number) => value.toString(16).padStart(8, '0')
  return `${part(a)}${part(b)}${part(a ^ b)}${part(a + b)}${part(a)}${part(b)}${part(a ^ 0x9e3779b9)}${part(b ^ 0x85ebca6b)}`
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) return fallbackHash(new Uint8Array(buffer))
  const digest = await subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('This image could not be read.'))
    image.src = url
  })
}

function render(image: HTMLImageElement, maxWidth: number): { canvas: HTMLCanvasElement; width: number; height: number } {
  const scale = Math.min(1, maxWidth / image.naturalWidth)
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is unavailable in this browser.')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, width, height)
  return { canvas, width, height }
}

function differenceHash(image: HTMLImageElement): string {
  const canvas = document.createElement('canvas')
  canvas.width = 9
  canvas.height = 8
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return '0'.repeat(64)
  context.drawImage(image, 0, 0, 9, 8)
  const data = context.getImageData(0, 0, 9, 8).data
  let bits = ''
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const left = (y * 9 + x) * 4
      const right = (y * 9 + x + 1) * 4
      const leftGray = data[left] * 0.299 + data[left + 1] * 0.587 + data[left + 2] * 0.114
      const rightGray = data[right] * 0.299 + data[right + 1] * 0.587 + data[right + 2] * 0.114
      bits += leftGray > rightGray ? '1' : '0'
    }
  }
  return bits
}

export async function analyzeImageFile(file: File): Promise<ImageAnalysis> {
  const buffer = await file.arrayBuffer()
  const hash = await sha256Hex(buffer)
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const phash = differenceHash(image)
    const thumb = render(image, 360)
    const ai = render(image, 720)
    return {
      hash,
      phash,
      thumb: thumb.canvas.toDataURL('image/jpeg', 0.68),
      aiImage: ai.canvas.toDataURL('image/jpeg', 0.8),
      width: image.naturalWidth,
      height: image.naturalHeight,
      type: file.type || 'image/jpeg',
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return Math.max(a.length, b.length)
  let distance = 0
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) distance += 1
  }
  return distance
}

export const NEAR_DUPLICATE_THRESHOLD = 8

export function findDuplicate(
  analysis: Pick<ImageAnalysis, 'hash' | 'phash'>,
  photos: Photo[],
): Photo | null {
  for (const photo of photos) {
    if (photo.hash === analysis.hash) return photo
    if (hammingDistance(photo.phash, analysis.phash) <= NEAR_DUPLICATE_THRESHOLD) return photo
  }
  return null
}

export function nextVerificationId(hash: string, existing: Set<string>): string {
  const clean = hash.replace(/[^a-f0-9]/gi, '').toUpperCase().padEnd(8, '0')
  const stamp = Date.now().toString(36).toUpperCase().replace(/[^0-9A-Z]/g, '').slice(-2) || 'AA'
  const base = `VER-${clean.slice(0, 4)}-${stamp}${clean.slice(4, 6)}`
  let candidate = base
  let attempt = 1
  while (existing.has(candidate)) {
    candidate = `${base}${attempt}`
    attempt += 1
  }
  return candidate
}
