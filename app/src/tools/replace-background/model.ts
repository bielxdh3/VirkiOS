// The cut-out comes from the RMBG-1.4 model of the Remove background tool (transformers.js, from the Hugging Face Hub).
import { RawImage, pipeline } from '@huggingface/transformers';
import type { BackgroundRemovalPipeline, ProgressInfo } from '@huggingface/transformers';
import '@/utils/transformers-env';
import type { Pixels } from '../_image-ai/pixels';
import { pixelsFromRaw } from '../image-upscale/service';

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

/** The picture with the background made see-through. */
async function cutOut(src: Pixels, onDownload: (fraction: number) => void): Promise<Pixels> {
  const run = await load(onDownload);
  const rgba = new RawImage(src.data, src.width, src.height, 4);
  const results = await run(rgba);
  return pixelsFromRaw(results[0]);
}
