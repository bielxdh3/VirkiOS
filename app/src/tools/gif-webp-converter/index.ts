import Gif from '~icons/tabler/gif';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, boundedNumber, runMedia, failure } from '../_omni-utils/video-run';
import { convertGifWebp } from './service';

export const tool = defineVkTool({
  id: 'gif-webp-converter',
  template: 'arquivos',
  category: 'Video',
  icon: Gif,
  keywords: ['gif', 'webp', 'animated', 'convert', 'animação', 'converter', 'animado'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/gif-webp.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/gif', 'image/webp'], ext: ['.gif', '.webp'] },
  preview: 'image',
  engine: 'ffmpeg',
  errors: [...MEDIA_ERRORS, 'webp-decoder'],
  options: [
    { kind: 'range', key: 'quality', min: 1, max: 100, default: 80 },
    { kind: 'checkbox', key: 'lossless', default: false },
    { kind: 'range', key: 'resizePercent', min: 10, max: 100, step: 5, default: 100 },
  ],
  run: (input, opts, ctx) => {
    // Animated WebP is read by the browser's own decoder; without it there is nothing to start from.
    if (input.file!.name.toLowerCase().endsWith('.webp') && !('ImageDecoder' in globalThis)) {
      return Promise.resolve(failure(input.id, 'webp-decoder'));
    }
    return runMedia(input.id, () => convertGifWebp(input.file!, {
      quality: boundedNumber(opts.quality, 80, 1, 100),
      lossless: Boolean(opts.lossless),
      resizePercent: boundedNumber(opts.resizePercent, 100, 10, 100),
    }, ctx));
  },
});
