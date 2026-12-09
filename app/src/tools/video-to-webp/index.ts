import Movie from '~icons/tabler/movie';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT, boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { videoToWebp } from './service';

export const tool = defineVkTool({
  id: 'video-to-webp',
  template: 'arquivos',
  category: 'Video',
  icon: Movie,
  keywords: ['video', 'webp', 'animated', 'animation', 'gif', 'animado', 'animação'],
  source: snapotter('video-to-webp'),
  accept: VIDEO_ACCEPT,
  preview: 'image',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video'],
  options: [
    { kind: 'number', key: 'fps', default: 12, min: 1, max: 30, step: 1 },
    { kind: 'number', key: 'width', default: 480, min: 16, max: 1920, step: 1, unit: 'px' },
    { kind: 'number', key: 'quality', default: 75, min: 1, max: 100, step: 1 },
    { kind: 'checkbox', key: 'loop', default: true },
  ],
  run: (input, opts, ctx) => runB(input.id, () => videoToWebp(input.file!, {
    fps: Math.round(boundedNumber(opts.fps, 12, 1, 30)),
    width: Math.round(boundedNumber(opts.width, 480, 16, 1920)),
    quality: Math.round(boundedNumber(opts.quality, 75, 1, 100)),
    loop: Boolean(opts.loop),
  }, ctx)),
});
