// The only browser-bound part of the picture tools: decoding and encoding files, and drawing text. Everything else is
// pure pixel math (see `pixels.ts`), so it is tested in node.
import type { VkInput } from '@/virki/kit/define-vk-tool';
import type { VkItemResult } from '@/virki/kit/job-runner';
import { hasAlpha, flattenOn } from './pixels';
import type { Pixels } from './pixels';
import { wrapText } from './text';

export { readPixels, writePixels, rasterizeText, runPixels, pixelsResult, UnreadableError, baseName, newName, ENCODABLE };
export type { TextStyle, PixelRunOptions };

const ENCODABLE = ['image/png', 'image/jpeg', 'image/webp'];
const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

class UnreadableError extends Error {
  constructor(cause: unknown) {
    super('unreadable image', { cause });
    this.name = 'UnreadableError';
  }
}

const baseName = (name: string) => name.replace(/\.[^/.]+$/, '');
const newName = (name: string, suffix: string, type: string) => `${baseName(name)}${suffix}.${EXTENSIONS[type] ?? 'png'}`;

async function readPixels(file: Blob): Promise<Pixels> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width: image.width, height: image.height, data: image.data };
  }
  catch (error) {
    throw new UnreadableError(error);
  }
}

async function writePixels(px: Pixels, mime = 'image/png', quality = 0.92): Promise<Blob> {
  const canvas = new OffscreenCanvas(px.width, px.height);
  const source = mime === 'image/jpeg' ? flattenOn(px) : px;
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(source.data), source.width, source.height), 0, 0);
  const blob = await canvas.convertToBlob({ type: mime, quality });
  return blob;
}

interface TextStyle {
  family: string;
  size: number;
  weight?: string;
  color: string;
  align?: 'left' | 'center' | 'right';
  /** Line height as a multiple of the size. */
  lineHeight?: number;
  strokeColor?: string;
  /** In pixels. */
  strokeWidth?: number;
  /** Breaks lines wider than this (pixels). */
  maxWidth?: number;
  uppercase?: boolean;
  /** Empty space around the text, in pixels. */
  padding?: number;
}

/** The text drawn on a transparent layer, sized to fit. */
function rasterizeText(text: string, style: TextStyle): Pixels {
  const probe = new OffscreenCanvas(1, 1).getContext('2d')!;
  const font = `${style.weight ?? 'bold'} ${style.size}px ${style.family}`;
  probe.font = font;
  const shown = style.uppercase ? text.toUpperCase() : text;
  const lines = style.maxWidth ? wrapText(shown, style.maxWidth, (s) => probe.measureText(s).width) : shown.split(/\r?\n/);
  const pad = Math.ceil((style.padding ?? 0) + (style.strokeWidth ?? 0));
  const lineH = style.size * (style.lineHeight ?? 1.2);
  const width = Math.max(1, Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width), 1)) + pad * 2);
  const height = Math.max(1, Math.ceil(lines.length * lineH) + pad * 2);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const align = style.align ?? 'center';
  ctx.textAlign = align;
  const x = align === 'left' ? pad : align === 'right' ? width - pad : width / 2;
  lines.forEach((line, i) => {
    const y = pad + lineH * i + lineH / 2;
    if (style.strokeColor && style.strokeWidth) {
      ctx.strokeStyle = style.strokeColor;
      ctx.lineWidth = style.strokeWidth * 2;
      ctx.strokeText(line, x, y);
    }
    ctx.fillStyle = style.color;
    ctx.fillText(line, x, y);
  });
  const image = ctx.getImageData(0, 0, width, height);
  return { width, height, data: image.data };
}

interface PixelRunOptions {
  /** Added to the file name before the extension, e.g. `-sharp`. */
  suffix: string;
  /** The result may have see-through parts: JPEG cannot keep them, so it comes out as PNG. */
  quality?: number;
  /** Always write this type (e.g. 'image/png' for a circle crop). */
  mime?: string;
}

/** The type to write: the original's own when the browser can encode it and the result fits it, else PNG. */
function pickMime(original: Blob, px: Pixels, forced?: string): string {
  if (forced) {
    return forced;
  }
  if (original.type === 'image/webp') {
    return 'image/webp';
  }
  return original.type === 'image/jpeg' && !hasAlpha(px) ? 'image/jpeg' : 'image/png';
}

async function pixelsResult(id: string, original: File, px: Pixels, options: PixelRunOptions): Promise<VkItemResult> {
  const mime = pickMime(original, px, options.mime);
  const blob = await writePixels(px, mime, options.quality ?? 0.92);
  const name = newName(original.name, options.suffix, blob.type);
  return { id, status: 'ok', blob: new File([blob], name, { type: blob.type }), name, bytesBefore: original.size, bytesAfter: blob.size };
}

/** Reads the picture, lets the tool change it, writes it back. A file the browser cannot open comes back as `unreadable`. */
async function runPixels(input: VkInput, transform: (px: Pixels) => Pixels | Promise<Pixels>, options: PixelRunOptions): Promise<VkItemResult> {
  const file = input.file!;
  let px: Pixels;
  try {
    px = await readPixels(file);
  }
  catch (error) {
    if (error instanceof UnreadableError) {
      return { id: input.id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
    }
    throw error;
  }
  return pixelsResult(input.id, file, await transform(px), options);
}
