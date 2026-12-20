import { describe, expect, it } from 'vitest';
import { workerAssetURL } from './ffmpeg-assets';

describe('FFmpeg worker asset URLs', () => {
  it('copies embedded JavaScript and WASM bytes to temporary Blob URLs', async () => {
    const nativeURL = globalThis.URL;
    const originalCreate = Object.getOwnPropertyDescriptor(nativeURL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(nativeURL, 'revokeObjectURL');
    const blobs: Blob[] = [];
    const revoked: string[] = [];
    let nextURL = 0;
    Object.defineProperty(nativeURL, 'createObjectURL', {
      configurable: true,
      value: (blob: Blob) => {
        blobs.push(blob);
        nextURL += 1;
        return `blob:ffmpeg-test-${nextURL}`;
      },
    });
    Object.defineProperty(nativeURL, 'revokeObjectURL', {
      configurable: true,
      value: (url: string) => revoked.push(url),
    });

    const core = workerAssetURL('data:text/javascript;base64,Y29yZQ==');
    const wasm = workerAssetURL('data:application/wasm;base64,AAECAwQ=');
    try {
      expect(core.url).toBe('blob:ffmpeg-test-1');
      expect(wasm.url).toBe('blob:ffmpeg-test-2');
      expect(blobs.map(({ type }) => type)).toEqual(['text/javascript', 'application/wasm']);
      expect(await blobs[0].text()).toBe('core');
      expect([...new Uint8Array(await blobs[1].arrayBuffer())]).toEqual([0, 1, 2, 3, 4]);
    }
    finally {
      core.release();
      wasm.release();
      if (originalCreate) {
        Object.defineProperty(nativeURL, 'createObjectURL', originalCreate);
      }
      else {
        Reflect.deleteProperty(nativeURL, 'createObjectURL');
      }
      if (originalRevoke) {
        Object.defineProperty(nativeURL, 'revokeObjectURL', originalRevoke);
      }
      else {
        Reflect.deleteProperty(nativeURL, 'revokeObjectURL');
      }
    }

    expect(revoked).toEqual(['blob:ffmpeg-test-1', 'blob:ffmpeg-test-2']);
  });
});
