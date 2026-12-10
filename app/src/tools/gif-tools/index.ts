import Movie from '~icons/tabler/movie';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, boundedNumber, runMedia } from '../_omni-utils/video-run';
import { pick } from '../_image-kit/options';
import { editGif, OPERATIONS } from './service';

export const tool = defineVkTool({
  id: 'gif-tools',
  template: 'arquivos',
  category: 'Video',
  icon: Movie,
  keywords: ['gif', 'crop', 'trim', 'cut', 'reverse', 'resize', 'animated', 'recortar', 'cortar', 'reverter', 'redimensionar', 'animação'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/gif-tools.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/gif'], ext: ['.gif'] },
  preview: 'image',
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [
    { kind: 'select', key: 'operation', values: [...OPERATIONS], default: 'resize' },
    { kind: 'number', key: 'width', unit: 'px', min: 1, max: 4000, default: 320 },
    { kind: 'number', key: 'cropX', unit: 'px', min: 0, max: 8000, default: 0 },
    { kind: 'number', key: 'cropY', unit: 'px', min: 0, max: 8000, default: 0 },
    { kind: 'number', key: 'cropWidth', unit: 'px', min: 1, max: 8000, default: 200 },
    { kind: 'number', key: 'cropHeight', unit: 'px', min: 1, max: 8000, default: 200 },
    { kind: 'number', key: 'start', unit: 's', min: 0, max: 3600, step: 0.1, default: 0 },
    { kind: 'number', key: 'end', unit: 's', min: 0, max: 3600, step: 0.1, default: 0 },
  ],
  run: (input, opts, ctx) =>
    runMedia(input.id, () => editGif(input.file!, {
      operation: pick(opts.operation, OPERATIONS),
      width: boundedNumber(opts.width, 320, 1, 4000),
      cropX: boundedNumber(opts.cropX, 0, 0, 8000),
      cropY: boundedNumber(opts.cropY, 0, 0, 8000),
      cropWidth: boundedNumber(opts.cropWidth, 200, 1, 8000),
      cropHeight: boundedNumber(opts.cropHeight, 200, 1, 8000),
      start: boundedNumber(opts.start, 0, 0, 3600),
      end: boundedNumber(opts.end, 0, 0, 3600),
    }, ctx)),
});
