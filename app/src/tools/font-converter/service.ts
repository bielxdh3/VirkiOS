// Font conversion between TTF, OTF, WOFF and WOFF2 with fonteditor-core (MIT, https://github.com/kekee000/fonteditor-core).
// OTF files can be read; fonteditor-core writes TrueType outlines, so the output formats are TTF, WOFF and WOFF2.
import { Font, woff2 } from 'fonteditor-core';
import { unzlibSync, zlibSync } from 'fflate';

export type FontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';
export type FontTarget = 'ttf' | 'woff' | 'woff2';

export class UnreadableFontError extends Error {
  constructor(cause?: unknown) {
    super('unreadable font', { cause });
    this.name = 'UnreadableFontError';
  }
}

/** The format a font really is, from its first bytes. */
export function detectFormat(bytes: Uint8Array): FontFormat | null {
  const tag = String.fromCharCode(...bytes.slice(0, 4));
  if (tag === 'wOFF') {
    return 'woff';
  }
  if (tag === 'wOF2') {
    return 'woff2';
  }
  if (tag === 'OTTO') {
    return 'otf';
  }
  if (tag === 'true' || (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0)) {
    return 'ttf';
  }
  return null;
}

let woff2Ready: Promise<unknown> | null = null;

export interface ConvertFontOptions {
  /** Where the WOFF2 engine (woff2.wasm) comes from: a URL in the browser; without it (Node, the tests) fonteditor-core reads its own copy. */
  wasm?: string | ArrayBuffer;
}

/** Returns the converted font, or `'same'` when it already is in the wanted format. */
export async function convertFont(file: File, target: FontTarget, { wasm }: ConvertFontOptions): Promise<File | 'same'> {
  const input = new Uint8Array(await file.arrayBuffer());
  const from = detectFormat(input);
  if (!from) {
    throw new UnreadableFontError();
  }
  if (from === target) {
    return 'same';
  }
  try {
    if (from === 'woff2' || target === 'woff2') {
      woff2Ready ??= woff2.init(wasm);
      await woff2Ready;
    }
    const font = Font.create(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength) as ArrayBuffer, { type: from, inflate: (data: number[]) => Array.from(unzlibSync(Uint8Array.from(data))) });
    const out = font.write({ type: target, toBuffer: true, deflate: (data: number[]) => Array.from(zlibSync(Uint8Array.from(data))) }) as ArrayBuffer | Uint8Array;
    const base = file.name.replace(/\.[^.]+$/, '');
    const mime = target === 'ttf' ? 'font/ttf' : `font/${target}`;
    return new File([out as BlobPart], `${base}.${target}`, { type: mime });
  }
  catch (error) {
    woff2Ready = null;
    throw new UnreadableFontError(error);
  }
}
