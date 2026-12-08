// Test helper: jsdom neither decodes pictures nor draws, so the image tools are tested against this stand-in.
import { vi } from 'vitest';

export { fakeCanvas };

/** Every picture has `size` and holds `pixels`; `log` keeps the drawing calls and `written()` the pixels put back. */
function fakeCanvas(pixels: number[], size = { width: pixels.length / 4, height: 1 }) {
  const log: unknown[][] = [];
  let put: number[] = [];
  const gradient = { addColorStop: (offset: number, color: string) => log.push(['stop', offset, color]) };
  const context = {
    globalAlpha: 1,
    fillStyle: '' as unknown,
    clearRect: (...args: number[]) => log.push(['clearRect', ...args]),
    drawImage: () => log.push(['drawImage', context.globalAlpha]),
    fillRect: (...args: number[]) => log.push(['fillRect', context.fillStyle === gradient ? 'gradient' : context.fillStyle, ...args]),
    createLinearGradient: (...args: number[]) => (log.push(['linear', ...args]), gradient),
    createRadialGradient: (...args: number[]) => (log.push(['radial', ...args]), gradient),
    getImageData: () => ({ data: new Uint8ClampedArray(pixels), ...size }),
    putImageData: (image: { data: Uint8ClampedArray }) => (put = [...image.data]),
  };
  vi.stubGlobal('Image', class {
    width = size.width;
    height = size.height;
    src = '';
    decode = async () => {};
  });
  vi.stubGlobal('ImageData', class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  });
  vi.stubGlobal('URL', Object.assign(Object.create(URL), { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  // Like a browser: a type it cannot encode comes out as PNG.
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => {
    done(new Blob(['x'], { type: type === 'image/jpeg' || type === 'image/webp' ? type : 'image/png' }));
  });
  return { log, written: () => put };
}
