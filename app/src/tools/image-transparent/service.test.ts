// @vitest-environment jsdom
// Tests written for the Virki: in OmniTools the logic lives inside src/pages/tools/image/generic/create-transparent/index.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { fakeCanvas } from '../_omni-utils/fake-canvas';
import { makeTransparent } from './service';

const image = (pixels: number[]) => new ImageData(new Uint8ClampedArray(pixels), pixels.length / 4, 1);

beforeEach(() => {
  // jsdom has no ImageData without the native canvas package.
  vi.stubGlobal('ImageData', class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('makeTransparent', () => {
  it('clears the pixel of the colour and leaves one outside the tolerance untouched', () => {
    const out = makeTransparent(image([255, 0, 0, 255, 0, 0, 255, 255]), '#ff0000', 10);
    expect(out.data[3]).toBe(0);
    expect(Array.from(out.data.slice(4))).toEqual([0, 0, 255, 255]);
    expect([out.width, out.height]).toEqual([2, 1]);
  });

  it('does not change the picture it was given', () => {
    const input = image([255, 255, 255, 255]);
    makeTransparent(input, '#ffffff', 10);
    expect(input.data[3]).toBe(255);
  });

  it('the tolerance reaches near colours', () => {
    expect(makeTransparent(image([240, 240, 240, 255]), 'white', 10).data[3]).toBe(0);
    expect(makeTransparent(image([240, 240, 240, 255]), 'white', 0).data[3]).toBe(255);
  });
});

describe('image-transparent tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'image-transparent')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it('opens on the Visual template with the eyedropper, live', async () => {
    const { template, category, visual, live, options } = await config();
    expect([template, category, live, visual]).toEqual(['visual', 'Images', true, { pick: 'color' }]);
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([['color', 'color', '#ffffff'], ['tolerance', 'range', 10]]);
  });

  it('always gives a PNG named after the original', async () => {
    const canvas = fakeCanvas([255, 255, 255, 255]);
    const { run } = await config();
    const result = await run({ id: 'visual', file: new File(['x'], 'foto.jpg', { type: 'image/jpeg' }) }, { color: '#ffffff', tolerance: 10 }, ctx);
    expect(result).toMatchObject({ id: 'visual', status: 'ok', name: 'foto.png' });
    expect(result.blob?.type).toBe('image/png');
    expect(canvas.written()[3]).toBe(0);
  });
});
