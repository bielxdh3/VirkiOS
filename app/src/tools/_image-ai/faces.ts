// Face detection in the browser with MediaPipe's BlazeFace (https://ai.google.dev/edge/mediapipe, Apache-2.0). The model
// file (230 KB) comes from the Hugging Face Hub like the other models of this portal (and follows its mirror setting);
// the runtime (WASM) is shipped with the app.
import { FaceDetector } from '@mediapipe/tasks-vision';
import { env } from '@huggingface/transformers';
import wasmLoaderUrl from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import wasmBinaryUrl from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import '@/utils/transformers-env';
import { modelUrl } from './model-url';
import type { Pixels } from './pixels';
import { toFaceBoxes } from './face-box';
import type { FaceBox } from './face-box';

export { detectFaces, MODEL_PATH };

const MODEL_PATH = 'litert-community/MediaPipe-FaceDetector-BlazeFace-Short-Range/resolve/main/blaze_face_short_range.tflite';

let detector: Promise<FaceDetector> | undefined;

function load(): Promise<FaceDetector> {
  detector ??= FaceDetector.createFromOptions(
    { wasmLoaderPath: wasmLoaderUrl, wasmBinaryPath: wasmBinaryUrl },
    { baseOptions: { modelAssetPath: modelUrl(MODEL_PATH, env.remoteHost) }, runningMode: 'IMAGE', minDetectionConfidence: 0.5 },
  ).catch((error) => {
    detector = undefined;
    throw error;
  });
  return detector;
}

/** Every face found, biggest first. */
async function detectFaces(px: Pixels): Promise<FaceBox[]> {
  const faceDetector = await load();
  const canvas = new OffscreenCanvas(px.width, px.height);
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.data), px.width, px.height), 0, 0);
  const result = faceDetector.detect(canvas as unknown as HTMLCanvasElement);
  return toFaceBoxes(result.detections, px.width, px.height);
}
