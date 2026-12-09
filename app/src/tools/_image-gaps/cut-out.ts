// The cut-out model of the Remove background tool: RMBG-1.4 through transformers.js (from the Hugging Face Hub).
import { RawImage, pipeline } from '@huggingface/transformers';
import type { BackgroundRemovalPipeline, ProgressInfo } from '@huggingface/transformers';
import '@/utils/transformers-env';
import { createPixels } from './pixels';
import type { Pixels } from './pixels';

export { cutOut };

let remover: Promise<BackgroundRemovalPipeline> | undefined;

function load(onDownload: (fraction: number) => void): Promise<BackgroundRemovalPipeline> {
  remover ??= (pipeline('background-removal', 'briaai/RMBG-1.4', {
    progress_callback: (p: ProgressInfo) => {
      if ('progress' in p && typeof p.progress === 'number') {
        onDownload(p.progress / 100);
      }
    },
  }) as unknown as Promise<BackgroundRemovalPipeline>).catch((error) => {
    remover = undefined;
    throw error;
  });
  return remover;
}

/** What transformers.js gives back (1, 3 or 4 channels per pixel) as RGBA. */
function pixelsFromRaw(raw: { data: ArrayLike<number>; width: number; height: number; channels: number }): Pixels {
  const out = createPixels(raw.width, raw.height);
  for (let i = 0; i < raw.width * raw.height; i++) {
    const r = raw.data[i * raw.channels];
    out.data[i * 4] = r;
    out.data[i * 4 + 1] = raw.channels > 1 ? raw.data[i * raw.channels + 1] : r;
    out.data[i * 4 + 2] = raw.channels > 1 ? raw.data[i * raw.channels + 2] : r;
    out.data[i * 4 + 3] = raw.channels === 4 ? raw.data[i * raw.channels + 3] : 255;
  }
  return out;
}

/** The picture with the background made see-through. */
async function cutOut(src: Pixels, onDownload: (fraction: number) => void): Promise<Pixels> {
  const run = await load(onDownload);
  const results = await run(new RawImage(src.data, src.width, src.height, 4));
  return pixelsFromRaw(results[0]);
}
