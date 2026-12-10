import Vips from 'wasm-vips';
import { describe, expect, it } from 'vitest';
import source from './index.ts?raw';
import { UnreadableImageError, convertWithVips } from './service';
import type { VipsApi } from './service';

const engine = () => Vips() as Promise<VipsApi>;

// Found in the browser: a .bmp was accepted and then reported as damaged, because libvips has no BMP reader (the
// ImageMagick tool does BMP). The list of accepted extensions must only hold what libvips can open.
describe('vips-converter accepted files', () => {
  it('cannot read BMP, so it is not offered', async () => {
    const header = new Uint8Array(54);
    const view = new DataView(header.buffer);
    header.set([0x42, 0x4D]);
    view.setUint32(2, 54 + 8, true);
    view.setUint32(10, 54, true);
    view.setUint32(14, 40, true);
    view.setInt32(18, 2, true);
    view.setInt32(22, 1, true);
    view.setUint16(26, 1, true);
    view.setUint16(28, 24, true);
    await expect(convertWithVips(new File([header, new Uint8Array(8)], 'a.bmp'), { outputFormat: 'png', engine })).rejects.toBeInstanceOf(UnreadableImageError);
    expect(source).not.toContain("'.bmp'");
    // `image/*` would still let a BMP in by its type.
    expect(source).not.toContain("'image/*'");
  });
});
