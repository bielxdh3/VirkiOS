// @vitest-environment jsdom
// Tests written for the Virki: OmniTools (src/pages/tools/image/generic/change-colors) has none.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { fakeCanvas } from '../_omni-utils/fake-canvas';
import { processImage, replaceColor } from './service';

const WHITE: [number, number, number, number] = [255, 255, 255, 255];
const BLACK: [number, number, number, number] = [0, 0, 0, 255];
const ctx = { signal: new AbortController().signal, progress: () => {} };
const config = async () => {
  await import('./index');
  return vkToolConfigs().find((c) => c.id === 'image-change-colors')!;
};
const png = (name = 'logo.png', type = 'image/png') => new File(['x'], name, { type });
const readText = (blob: Blob) => new Promise<string>((resolve) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.readAsText(blob);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('replaceColor', () => {
  it('replaces the pixels within the similarity and leaves the others', () => {
    // white, near white (inside 10%), red
    const data = new Uint8ClampedArray([255, 255, 255, 255, 240, 240, 240, 255, 255, 0, 0, 255]);
    replaceColor(data, WHITE, BLACK, 10);
    expect([...data]).toEqual([0, 0, 0, 255, 0, 0, 0, 255, 255, 0, 0, 255]);
  });

  it('the alpha counts: "transparent" matches only see-through pixels', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]);
    replaceColor(data, [0, 0, 0, 0], WHITE, 10);
    expect([...data]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
  });
});

describe('processImage', () => {
  it('rewrites the colours of an SVG as text', async () => {
    const svg = new File(['<svg><rect fill="#fff"/><rect fill="white"/><rect fill="rgb(255, 255, 255)"/><rect fill="#ff0000"/></svg>'], 'a.svg', { type: 'image/svg+xml' });
    const out = await processImage(svg, WHITE, BLACK, 10);
    expect(out.type).toBe('image/svg+xml');
    expect(await readText(out)).toBe('<svg><rect fill="#000000ff"/><rect fill="#000000ff"/><rect fill="rgb(0, 0, 0)"/><rect fill="#ff0000"/></svg>');
  });
});

describe('image-change-colors tool', () => {
  it('opens on the Visual template with the eyedropper, live, and the original defaults', async () => {
    const { template, category, visual, live, options } = await config();
    expect([template, category, live, visual]).toEqual(['visual', 'Images', true, { pick: 'fromColor', pickUnticks: 'fromTransparent' }]);
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([
      ['fromColor', 'color', '#ffffff'],
      ['fromTransparent', 'checkbox', false],
      ['similarity', 'range', 10],
      ['toColor', 'color', '#000000'],
      ['toTransparent', 'checkbox', false],
    ]);
  });

  const defaults = { fromColor: '#ffffff', fromTransparent: false, similarity: 10, toColor: '#000000', toTransparent: false };

  it('keeps the name and type of the picture', async () => {
    const canvas = fakeCanvas([255, 255, 255, 255]);
    const { run } = await config();
    const result = await run({ id: 'visual', file: png() }, defaults, ctx);
    expect(result).toMatchObject({ id: 'visual', status: 'ok', name: 'logo.png' });
    expect(result.blob?.type).toBe('image/png');
    expect(canvas.written()).toEqual([0, 0, 0, 255]);
  });

  it('accepts the rgb() the colour field can give', async () => {
    const canvas = fakeCanvas([255, 0, 0, 255]);
    const { run } = await config();
    await run({ id: 'visual', file: png() }, { ...defaults, fromColor: 'rgb(255, 0, 0)', toColor: '#00ff00' }, ctx);
    expect(canvas.written()).toEqual([0, 255, 0, 255]);
  });

  it('a JPG that gets transparent parts comes out as PNG, not black', async () => {
    const canvas = fakeCanvas([255, 255, 255, 255]);
    const { run } = await config();
    const result = await run({ id: 'visual', file: png('foto.jpg', 'image/jpeg') }, { ...defaults, toTransparent: true }, ctx);
    expect(canvas.written()).toEqual([0, 0, 0, 0]);
    expect([result.name, result.blob?.type]).toEqual(['foto.png', 'image/png']);
  });

  it('replaces transparent pixels when asked', async () => {
    const canvas = fakeCanvas([0, 0, 0, 0]);
    const { run } = await config();
    await run({ id: 'visual', file: png() }, { ...defaults, fromTransparent: true, toColor: '#ff0000' }, ctx);
    expect(canvas.written()).toEqual([255, 0, 0, 255]);
  });
});
