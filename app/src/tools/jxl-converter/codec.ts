// JPEG XL codec from jSquash (https://github.com/jamsinclair/jSquash, @jsquash/jxl 1.3.0, Apache-2.0). The single-thread
// builds are loaded directly: jSquash's own `init` picks the multi-thread encoder when threads exist, whose emscripten
// worker does not survive bundling. The `.wasm` files are bundled by Vite and served by the portal.
import decoderFactory from '@jsquash/jxl/codec/dec/jxl_dec.js';
import encoderFactory from '@jsquash/jxl/codec/enc/jxl_enc.js';
import { defaultOptions } from '@jsquash/jxl/meta.js';
import decoderUrl from '@jsquash/jxl/codec/dec/jxl_dec.wasm?url';
import encoderUrl from '@jsquash/jxl/codec/enc/jxl_enc.wasm?url';
import type { JXLModule as DecoderModule } from '@jsquash/jxl/codec/dec/jxl_dec.js';
import type { JXLModule as EncoderModule } from '@jsquash/jxl/codec/enc/jxl_enc.js';

/** Where the codecs come from; tests pass the wasm bytes read from disk. */
export interface CodecSources {
  decoder?: { wasmBinary: ArrayBuffer } | { url: string };
  encoder?: { wasmBinary: ArrayBuffer } | { url: string };
}

let decoder: Promise<DecoderModule> | undefined;
let encoder: Promise<EncoderModule> | undefined;
let sources: CodecSources = { decoder: { url: decoderUrl }, encoder: { url: encoderUrl } };

export function setCodecSources(next: CodecSources) {
  sources = next;
  decoder = undefined;
  encoder = undefined;
}

function moduleOptions(source: CodecSources['decoder']) {
  return source && 'wasmBinary' in source
    ? { noInitialRun: true, wasmBinary: source.wasmBinary }
    : { noInitialRun: true, locateFile: () => (source as { url: string }).url };
}

export async function decodeJxl(buffer: ArrayBuffer): Promise<ImageData> {
  decoder ??= decoderFactory(moduleOptions(sources.decoder));
  const module = await decoder!;
  const result = module.decode(buffer);
  if (!result) {
    throw new Error('JPEG XL decode failed');
  }
  return result;
}

export async function encodeJxl(image: ImageData, quality: number): Promise<Uint8Array<ArrayBuffer>> {
  encoder ??= encoderFactory(moduleOptions(sources.encoder));
  const module = await encoder!;
  const options = quality >= 100
    ? { ...defaultOptions, quality: 100, lossless: true }
    : { ...defaultOptions, quality };
  const result = module.encode(image.data, image.width, image.height, options);
  if (!result) {
    throw new Error('JPEG XL encode failed');
  }
  // Copy out of the wasm memory, which the next call may reuse.
  const copy = new Uint8Array(new ArrayBuffer(result.byteLength));
  copy.set(result);
  return copy;
}
