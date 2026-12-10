import Adjustments from '~icons/tabler/adjustments-horizontal';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT, boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { adjustVideoColor } from './service';

export const tool = defineVkTool({
  id: 'video-color',
  template: 'arquivos',
  category: 'Video',
  icon: Adjustments,
  keywords: ['video', 'color', 'brightness', 'contrast', 'saturation', 'gamma', 'cor', 'brilho', 'contraste', 'saturação'],
  source: snapotter('video-color'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video'],
  options: [
    { kind: 'range', key: 'brightness', default: 0, min: -1, max: 1, step: 0.05 },
    { kind: 'range', key: 'contrast', default: 1, min: 0, max: 4, step: 0.05 },
    { kind: 'range', key: 'saturation', default: 1, min: 0, max: 3, step: 0.05 },
    { kind: 'range', key: 'gamma', default: 1, min: 0.1, max: 10, step: 0.1 },
  ],
  run: (input, opts, ctx) => runB(input.id, () => adjustVideoColor(input.file!, {
    brightness: boundedNumber(opts.brightness, 0, -1, 1),
    contrast: boundedNumber(opts.contrast, 1, 0, 4),
    saturation: boundedNumber(opts.saturation, 1, 0, 3),
    gamma: boundedNumber(opts.gamma, 1, 0.1, 10),
  }, ctx)),
});
