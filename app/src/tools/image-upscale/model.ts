// Runs the Swin2SR model of the chosen size in the browser (transformers.js, ONNX runtime shipped with the app). The model
// file is downloaded from the Hugging Face Hub the first time and kept by the browser.
import { RawImage, pipeline } from '@huggingface/transformers';
import type { ProgressInfo } from '@huggingface/transformers';
import '@/utils/transformers-env';
import type { Pixels } from '../_image-ai/pixels';
import { MODELS, cropToScale, pixelsFromRaw, rgbOf } from './service';
import type { ModelId } from './service';

export { upscaleRgb };

const loaded = new Map<ModelId, Promise<(image: RawImage) => Promise<RawImage | RawImage[]>>>();

function load(model: ModelId, onDownload: (fraction: number) => void) {
  let ready = loaded.get(model);
  if (!ready) {
    ready = (pipeline('image-to-image', MODELS[model].id, {
      dtype: 'fp32',
      progress_callback: (p: ProgressInfo) => {
        if ('progress' in p && typeof p.progress === 'number') {
          onDownload(p.progress / 100);
        }
      },
    }) as unknown as Promise<(image: RawImage) => Promise<RawImage | RawImage[]>>).catch((error) => {
      loaded.delete(model);
      throw error;
    });
    loaded.set(model, ready);
  }
  return ready;
}

/** The picture made `scale` times bigger (colours only; the caller puts the alpha back). */
async function upscaleRgb(src: Pixels, model: ModelId, onDownload: (fraction: number) => void): Promise<Pixels> {
  const run = await load(model, onDownload);
  const result = await run(new RawImage(rgbOf(src), src.width, src.height, 3));
  const image = Array.isArray(result) ? result[0] : result;
  return cropToScale(pixelsFromRaw(image), src.width, src.height, MODELS[model].scale);
}
