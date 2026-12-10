// Runs the LaMa model with the ONNX runtime that the transformers.js tools already ship (same package and same WASM
// files, set up in `@/utils/transformers-env`). The 208 MB file is downloaded once and kept by the browser.
import * as ort from 'onnxruntime-web/webgpu';
import '@/utils/transformers-env';
import { fetchModel } from '../_image-gaps/model-file';
import { SIZE } from './service';

export { eraseWindow, MODEL_PATH, MODEL_MEGABYTES };

const MODEL_PATH = 'Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx';
const MODEL_MEGABYTES = 208;

let session: Promise<ort.InferenceSession> | undefined;

function load(onDownload: (fraction: number) => void, signal?: AbortSignal): Promise<ort.InferenceSession> {
  session ??= fetchModel(MODEL_PATH, onDownload, signal)
    .then((bytes) => ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }))
    .catch((error) => {
      session = undefined;
      throw error;
    });
  return session;
}

/** Fills the masked part of the 512 x 512 picture; returns the 3 x 512 x 512 output. */
async function eraseWindow(image: Float32Array, mask: Float32Array, onDownload: (fraction: number) => void, signal?: AbortSignal): Promise<Float32Array> {
  const s = await load(onDownload, signal);
  // The two inputs are the picture and the mask, in that order (names vary between exports).
  const [imageName, maskName] = s.inputNames;
  const result = await s.run({
    [imageName]: new ort.Tensor('float32', image, [1, 3, SIZE, SIZE]),
    [maskName]: new ort.Tensor('float32', mask, [1, 1, SIZE, SIZE]),
  });
  return result[s.outputNames[0]].data as Float32Array;
}
