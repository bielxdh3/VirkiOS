import Crop from '~icons/tabler/crop';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { mediaError } from '@/virki/kit/ffmpeg';
import { cropVideo, toPixels } from './service';

export const tool = defineVkTool({
  id: 'video-crop',
  template: 'visual',
  category: 'Video',
  icon: Crop,
  keywords: ['video', 'crop', 'cut', 'cortar', 'recortar', 'enquadrar'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/crop-video', license: 'MIT' },
  accept: { mime: ['video/*'], ext: [] },
  visual: { crop: true, media: 'video' },
  engine: 'ffmpeg',
  errors: ['media-engine', 'media-unreadable', 'media-failed', 'no-picture'],
  options: [],
  run: async (input, _opts, ctx) => {
    // A file that only has sound opens in the player but has no picture to crop.
    if (!input.size || !input.crop) {
      return { id: input.id, status: 'error', error: { code: 'no-picture' } };
    }
    try {
      const file = await cropVideo(input.file!, toPixels(input.crop, input.size), ctx);
      return { id: input.id, status: 'ok', blob: file, name: file.name, bytesBefore: input.file!.size, bytesAfter: file.size };
    }
    catch (error) {
      return { id: input.id, status: 'error', error: mediaError(error) };
    }
  },
});
