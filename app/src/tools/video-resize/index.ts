import Resize from '~icons/tabler/resize';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, boundedNumber, runMedia } from '../_omni-utils/video-run';
import { resizeVideo } from './service';
import type { ResizeOptions } from './service';

// libx264 refuses odd sizes.
const even = (value: unknown, max: number) => Math.max(2, Math.round(boundedNumber(value, 480, 1, max) / 2) * 2);

export const tool = defineVkTool({
  id: 'video-resize',
  template: 'arquivos',
  category: 'Video',
  icon: Resize,
  keywords: ['video', 'resize', 'redimensionar', 'resolução', 'tamanho'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/resize', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [
    { kind: 'segmented', key: 'mode', values: ['preset', 'custom'], default: 'preset' },
    // The original's one "width" field is two here: the preset list and the typed width.
    { kind: 'select', key: 'resolution', values: ['240', '360', '480', '720', '1080'], default: '480' },
    { kind: 'number', key: 'width', default: 480, min: 1, max: 7680, step: 1, unit: 'px' },
    { kind: 'number', key: 'height', default: 480, min: 1, max: 4320, step: 1, unit: 'px' },
    { kind: 'checkbox', key: 'maintainAspectRatio', default: true },
  ],
  run: async (input, opts, ctx) => {
    const mode = opts.mode === 'custom' ? 'custom' : 'preset';
    const options: ResizeOptions = {
      mode,
      width: mode === 'preset' ? Number(opts.resolution) : even(opts.width, 7680),
      height: even(opts.height, 4320),
      maintainAspectRatio: Boolean(opts.maintainAspectRatio),
    };
    return runMedia(input.id, () => resizeVideo(input.file!, options, ctx));
  },
});
