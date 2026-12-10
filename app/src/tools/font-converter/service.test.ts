import woffUrl from '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff?inline';
import woff2Url from '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2?inline';
import { unzlibSync } from 'fflate';
import { Font } from 'fonteditor-core';
import { describe, expect, it } from 'vitest';
import { UnreadableFontError, convertFont, detectFormat } from './service';

// Files come in as data URLs (`?inline`): the Vite config stubs Node's own file modules for the browser.
const fromDataUrl = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const files = {
  woff: fromDataUrl(woffUrl),
  woff2: fromDataUrl(woff2Url),
};
const wasm = undefined;
const bufferOf = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

const asFile = (data: Uint8Array, name: string) => new File([bufferOf(data)], name);
const familyOf = async (file: File, type: 'ttf' | 'woff' | 'woff2') => {
  const font = Font.create(await file.arrayBuffer(), { type, inflate: (data: number[]) => Array.from(unzlibSync(Uint8Array.from(data))) });
  return { family: font.get().name.fontFamily, glyphs: font.get().glyf.length };
};

describe('convertFont', () => {
  it('recognises the formats from the first bytes', () => {
    expect(detectFormat(files.woff)).toBe('woff');
    expect(detectFormat(files.woff2)).toBe('woff2');
  });

  it('turns WOFF into TTF and the result is a real TrueType font with the same glyphs', async () => {
    const woff = asFile(files.woff, 'dm.woff');
    const ttf = (await convertFont(woff, 'ttf', { wasm })) as File;
    expect(ttf.name).toBe('dm.ttf');
    expect(detectFormat(new Uint8Array(await ttf.arrayBuffer()))).toBe('ttf');
    const before = await familyOf(woff, 'woff');
    const after = await familyOf(ttf, 'ttf');
    expect(after.family).toBe(before.family);
    expect(after.glyphs).toBe(before.glyphs);
  });

  it('round trips WOFF2 -> TTF -> WOFF2 -> WOFF', async () => {
    const woff2 = asFile(files.woff2, 'dm.woff2');
    const ttf = (await convertFont(woff2, 'ttf', { wasm })) as File;
    const back = (await convertFont(ttf, 'woff2', { wasm })) as File;
    expect(back.name).toBe('dm.woff2');
    expect(detectFormat(new Uint8Array(await back.arrayBuffer()))).toBe('woff2');
    const woff = (await convertFont(back, 'woff', { wasm })) as File;
    expect(detectFormat(new Uint8Array(await woff.arrayBuffer()))).toBe('woff');
    expect((await familyOf(woff, 'woff')).glyphs).toBe((await familyOf(ttf, 'ttf')).glyphs);
  });

  it('says so when the font is already in the chosen format', async () => {
    expect(await convertFont(asFile(files.woff, 'dm.woff'), 'woff', { wasm })).toBe('same');
  });

  it('refuses a file that is not a font', async () => {
    await expect(convertFont(new File(['hello world'], 'x.ttf'), 'woff', { wasm })).rejects.toBeInstanceOf(UnreadableFontError);
  });
});
