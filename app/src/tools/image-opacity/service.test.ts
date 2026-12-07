// @vitest-environment jsdom
// Tests written for the Virki: OmniTools (src/pages/tools/image/generic/change-opacity) has none.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import { fakeCanvas } from '../_omni-utils/fake-canvas';
import { changeOpacity } from './service';
import type { OpacityOptions } from './service';

const base: OpacityOptions = {
  opacity: 0.5,
  mode: 'solid',
  gradientType: 'linear',
  gradientDirection: 'inside-out',
  backgroundMode: 'transparent',
  backgroundColor: '#ffffff',
  areaLeft: 0,
  areaTop: 0,
  areaWidth: 0,
  areaHeight: 0,
};
const png = new File(['x'], 'foto.png', { type: 'image/png' });
const jpg = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('changeOpacity', () => {
  it('solid: draws the picture with the chosen opacity, over nothing', async () => {
    const canvas = fakeCanvas([0, 0, 0, 255], { width: 40, height: 20 });
    const out = await changeOpacity(png, base);
    expect(canvas.log).toEqual([['clearRect', 0, 0, 40, 20], ['drawImage', 0.5]]);
    expect([out.name, out.type]).toEqual(['foto.png', 'image/png']);
  });

  it('solid with a background colour paints it first and keeps the JPG', async () => {
    const canvas = fakeCanvas([0, 0, 0, 255], { width: 40, height: 20 });
    const out = await changeOpacity(jpg, { ...base, backgroundMode: 'color', backgroundColor: '#ff0000' });
    expect(canvas.log).toEqual([['clearRect', 0, 0, 40, 20], ['fillRect', '#ff0000', 0, 0, 40, 20], ['drawImage', 0.5]]);
    expect(out.type).toBe('image/jpeg');
  });

  it('a see-through JPG comes out as PNG', async () => {
    fakeCanvas([0, 0, 0, 255]);
    const out = await changeOpacity(jpg, base);
    expect([out.name, out.type]).toEqual(['foto.png', 'image/png']);
  });

  it('linear gradient over the whole picture when the area is left at 0', async () => {
    const canvas = fakeCanvas([0, 0, 0, 255], { width: 40, height: 20 });
    await changeOpacity(png, { ...base, mode: 'gradient' });
    expect(canvas.log).toEqual([
      ['clearRect', 0, 0, 40, 20],
      ['drawImage', 1],
      ['linear', 0, 0, 40, 0],
      ['stop', 0, 'rgba(255,255,255,0.5)'],
      ['stop', 1, 'rgba(255,255,255,0)'],
      ['fillRect', 'gradient', 0, 0, 40, 20],
    ]);
  });

  it('radial gradient, outside in, over the chosen area and colour', async () => {
    const canvas = fakeCanvas([10, 20, 30, 255], { width: 40, height: 20 });
    await changeOpacity(png, { ...base, mode: 'gradient', gradientType: 'radial', gradientDirection: 'outside-in', backgroundMode: 'color', backgroundColor: '#0a141e', areaLeft: 10, areaTop: 2, areaWidth: 20, areaHeight: 10 });
    expect(canvas.log.slice(2)).toEqual([
      ['radial', 20, 7, 0, 20, 7, 5],
      ['stop', 0, 'rgba(10,20,30,0)'],
      ['stop', 1, 'rgba(10,20,30,0.5)'],
      ['fillRect', 'gradient', 10, 2, 20, 10],
    ]);
  });
});

describe('image-opacity tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'image-opacity')!;
  };

  it('is live on the Visual template with the original options and defaults', async () => {
    const { template, category, live, options, advanced } = await config();
    expect([template, category, live]).toEqual(['visual', 'Images', true]);
    const list = [...options, ...(advanced ?? []).flatMap((g) => g.options)];
    expect(Object.fromEntries(list.map((o) => [o.key, o.default]))).toEqual(base);
    expect(options.map((o) => [o.key, o.kind])).toEqual([['opacity', 'range'], ['mode', 'segmented'], ['backgroundMode', 'segmented'], ['backgroundColor', 'color']]);
  });

  it('run passes the options on; an emptied number field means 0', async () => {
    const canvas = fakeCanvas([0, 0, 0, 255], { width: 40, height: 20 });
    const { run } = await config();
    const ctx = { signal: new AbortController().signal, progress: () => {} };
    const result = await run({ id: 'visual', file: png }, { ...base, mode: 'gradient', areaLeft: null, areaWidth: null }, ctx);
    expect(result).toMatchObject({ id: 'visual', status: 'ok', name: 'foto.png' });
    expect(canvas.log.at(-1)).toEqual(['fillRect', 'gradient', 0, 0, 40, 20]);
  });
});

describe('image-opacity texts', () => {
  type Texts = { description: string; options: Record<string, { hint?: unknown }> };
  const texts = (messages: unknown) => (messages as { tools: Record<string, Texts> }).tools['image-opacity'];
  // Locale files may arrive precompiled, so read the text back from whatever shape they have.
  const text = (node: unknown) => JSON.stringify(node ?? '');

  it.each([
    ['pt', pt, 'Degradê', 'Imagem toda', '0 não muda nada'],
    ['en', en, 'Gradient', 'Whole image', '0 changes nothing'],
  ])('%s: the opacity hint tells both modes apart', (_, messages, gradient, solid, zero) => {
    const hint = text(texts(messages).options.opacity.hint);
    expect(hint).toContain(solid);
    expect(hint).toContain(gradient);
    expect(hint).toContain(zero);
  });

  it.each([['pt', pt, 'Degradê'], ['en', en, 'Gradient']])('%s: the gradient fields say they only work in gradient mode', (_, messages, gradient) => {
    for (const key of ['gradientType', 'gradientDirection', 'areaLeft']) {
      expect(text(texts(messages).options[key].hint)).toContain(gradient);
    }
  });

  it('does not promise transparency in gradient mode', () => {
    expect(text(texts(pt).description)).not.toContain('transparente, por inteiro ou em degradê');
    expect(text(texts(en).description)).not.toContain('all of it or as a gradient');
  });
});
