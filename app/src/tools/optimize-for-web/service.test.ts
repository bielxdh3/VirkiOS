import { beforeAll, describe, expect, it } from 'vitest';
import { solid } from '../_image-kit/test-helpers';
import { encodeAvif, setEncoderSource } from './codec';
import { fitWithin } from './service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const { createRequire } = globalThis.process.getBuiltinModule('node:module');
const require = createRequire(import.meta.url);

describe('fitWithin', () => {
  it('keeps the shape inside both limits', () => {
    expect(fitWithin(4000, 3000, 1600, 0)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(4000, 3000, 0, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(4000, 3000, 1000, 600)).toEqual({ width: 800, height: 600 });
  });

  it('never enlarges, and 0 means no limit', () => {
    expect(fitWithin(500, 400, 1600, 1600)).toEqual({ width: 500, height: 400 });
    expect(fitWithin(500, 400, 0, 0)).toEqual({ width: 500, height: 400 });
  });

  it('never goes below one pixel', () => {
    expect(fitWithin(1000, 1, 10, 0)).toEqual({ width: 10, height: 1 });
  });
});

describe('AVIF encoder (jSquash)', () => {
  beforeAll(() => {
    const file = require.resolve('@jsquash/avif/codec/enc/avif_enc.wasm');
    const bytes = readFileSync(file);
    setEncoderSource({ wasmBinary: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });
  });

  it('writes a real AVIF file (ftyp box with the avif brand)', async () => {
    const out = await encodeAvif(solid(16, 16, [200, 30, 60, 255]), 60);
    expect(new TextDecoder().decode(out.slice(4, 12))).toBe('ftypavif');
    expect(out.length).toBeGreaterThan(50);
  }, 60000);

  it('a lower quality gives a smaller file', async () => {
    const noisy = solid(64, 64, [0, 0, 0, 255]);
    for (let i = 0; i < noisy.data.length; i += 4) {
      noisy.data[i] = (i * 37) % 251;
      noisy.data[i + 1] = (i * 91) % 241;
      noisy.data[i + 2] = (i * 17) % 239;
    }
    const high = await encodeAvif(noisy, 90);
    const low = await encodeAvif(noisy, 10);
    expect(low.length).toBeLessThan(high.length);
  }, 60000);
});
