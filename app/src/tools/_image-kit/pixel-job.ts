// The heavy pixel tools, as jobs a Web Worker can run: the page sends the picture and the settings, and gets the new
// picture back. Keeping them off the page means the tab does not freeze and Cancel can really stop them.
import { removeNoise } from '../noise-removal/service';
import type { NoiseOptions } from '../noise-removal/service';
import { contentAwareResize } from '../content-aware-resize/service';
import type { ResizeOptions } from '../content-aware-resize/service';
import type { Pixels } from './pixels';

export type PixelJob =
  | { kind: 'noise-removal'; pixels: Pixels; options: Omit<NoiseOptions, 'onProgress' | 'signal'> }
  | { kind: 'content-aware-resize'; pixels: Pixels; options: Omit<ResizeOptions, 'onProgress' | 'signal'> };

export function runPixelJob(job: PixelJob, onProgress?: (fraction: number) => void): Pixels {
  if (job.kind === 'noise-removal') {
    return removeNoise(job.pixels, { ...job.options, onProgress });
  }
  return contentAwareResize(job.pixels, { ...job.options, onProgress });
}
