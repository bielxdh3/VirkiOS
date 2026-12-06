// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dust } from './dust';

const fakeCtx = () => ({
  fillStyle: '',
  strokeStyle: '',
  font: '',
  textBaseline: '',
  globalAlpha: 1,
  beginPath() {},
  roundRect() {},
  fill() {},
  stroke() {},
  fillText() {},
  fillRect() {},
  clearRect() {},
  scale() {},
  getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
});

let row: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx()) as never);
  document.body.innerHTML = '<div id="row">arquivo.pdf</div>';
  row = document.getElementById('row') as HTMLElement;
  row.getBoundingClientRect = () => ({ left: 10, top: 10, width: 120, height: 40, right: 130, bottom: 50, x: 10, y: 10, toJSON() {} });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('dust', () => {
  it('does nothing unless motion is "completas"', () => {
    expect(dust(row, { motion: 'reduzidas' })).toBeNull();
    expect(dust(row, { motion: 'desligadas' })).toBeNull();
    expect(document.querySelector('canvas')).toBeNull();
  });

  it('draws a marked canvas and removes it after 3 s even if no frame ever runs', () => {
    const cv = dust(row, { motion: 'completas' });
    expect(cv).not.toBeNull();
    expect(document.querySelector('canvas[data-vk-particles]')).toBe(cv);
    vi.advanceTimersByTime(2900);
    expect(document.body.contains(cv)).toBe(true);
    vi.advanceTimersByTime(200);
    expect(document.body.contains(cv)).toBe(false);
  });

  it('actually draws particles and tolerates a missing roundRect', () => {
    const ctx = { ...fakeCtx(), fillRect: vi.fn<() => void>(), rect: vi.fn<() => void>() } as Record<string, unknown>;
    delete ctx.roundRect;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ctx) as never);
    expect(dust(row, { motion: 'completas' })).not.toBeNull();
    expect(ctx.rect).toHaveBeenCalled();
    expect(ctx.fillRect).toHaveBeenCalled();
  });

  it('returns null for an element with no size', () => {
    row.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} });
    expect(dust(row, { motion: 'completas' })).toBeNull();
  });
});
