// AVIF encoder from jSquash (https://github.com/jamsinclair/jSquash, @jsquash/avif 2.1.1, Apache-2.0), loaded the same way
// as the JPEG XL codec of this portal: the single-thread build, its .wasm bundled by Vite and served by the portal.
import encoderFactory from '@jsquash/avif/codec/enc/avif_enc.js';
import { defaultOptions } from '@jsquash/avif/meta.js';
import encoderUrl from '@jsquash/avif/codec/enc/avif_enc.wasm?url';
import type { AVIFModule } from '@jsquash/avif/codec/enc/avif_enc.js';

/** Where the encoder comes from; tests pass the wasm bytes read from disk. */
export type EncoderSource = { wasmBinary: ArrayBuffer } | { url: string };

let encoder: Promise<AVIFModule> | undefined;
let source: EncoderSource = { url: encoderUrl };

export function setEncoderSource(next: EncoderSource) {
  source = next;
  encoder = undefined;
}

export async function encodeAvif(image: { data: Uint8ClampedArray; width: number; height: number }, quality: number): Promise<Uint8Array<ArrayBuffer>> {
  const options = 'wasmBinary' in source ? { noInitialRun: true, wasmBinary: source.wasmBinary } : { noInitialRun: true, locateFile: () => (source as { url: string }).url };
  encoder ??= encoderFactory(options);
  const module = (await encoder)!;
  const { lossless: _lossless, ...rest } = defaultOptions;
  const result = module.encode(image.data as unknown as Uint8Array<ArrayBuffer>, image.width, image.height, { ...rest, quality, qualityAlpha: -1 });
  if (!result) {
    throw new Error('AVIF encode failed');
  }
  // Copy out of the wasm memory, which the next call may reuse.
  const copy = new Uint8Array(new ArrayBuffer(result.byteLength));
  copy.set(result);
  return copy;
}
