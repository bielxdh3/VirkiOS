import type { VkInput } from '@/virki/kit/define-vk-tool';
import type { VkItemResult } from '@/virki/kit/job-runner';
import type { FaceBox } from './face-box';
import { runPixels } from './raster';
import type { PixelRunOptions } from './raster';
import type { Pixels } from './pixels';

export { runWithFaces };

class FaceEngineError extends Error {}
class NoFaceError extends Error {}

/**
 * Finds the faces, lets the tool change the picture, writes it back. Error codes: `unreadable` (the file did not open),
 * `face-engine` (the detector could not start, e.g. its model could not be downloaded) and `no-face`.
 */
async function runWithFaces(input: VkInput, change: (px: Pixels, faces: FaceBox[]) => Pixels | Promise<Pixels>, options: PixelRunOptions): Promise<VkItemResult> {
  try {
    return await runPixels(input, async (px) => {
      let faces: FaceBox[];
      try {
        faces = await (await import('./faces')).detectFaces(px);
      }
      catch (error) {
        throw new FaceEngineError(String(error));
      }
      if (faces.length === 0) {
        throw new NoFaceError();
      }
      return change(px, faces);
    }, options);
  }
  catch (error) {
    if (error instanceof FaceEngineError) {
      return { id: input.id, status: 'error', error: { code: 'face-engine', details: error.message } };
    }
    if (error instanceof NoFaceError) {
      return { id: input.id, status: 'error', error: { code: 'no-face' } };
    }
    throw error;
  }
}
