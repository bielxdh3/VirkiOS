import PhotoVideo from '~icons/tabler/photo-video';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { RESOLUTIONS, imagesToVideo } from './service';
import type { Resolution } from './service';

const RESOLUTION_KEYS = Object.keys(RESOLUTIONS) as Resolution[];

export const tool = defineVkTool({
  id: 'images-to-video',
  template: 'juntar',
  category: 'Video',
  icon: PhotoVideo,
  keywords: ['images', 'video', 'slideshow', 'photos', 'mp4', 'fade', 'imagens', 'fotos', 'apresentação', 'vídeo'],
  source: snapotter('images-to-video'),
  accept: { mime: ['image/png', 'image/jpeg', 'image/webp'], ext: ['.png', '.jpg', '.jpeg', '.webp'] },
  limits: { maxFiles: 60 },
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-images'],
  options: [
    { kind: 'number', key: 'secondsPerImage', default: 2, min: 0.5, max: 10, step: 0.5, unit: 's' },
    { kind: 'select', key: 'resolution', values: RESOLUTION_KEYS, default: '720p' },
    { kind: 'checkbox', key: 'fade', default: false },
    { kind: 'number', key: 'fps', default: 30, min: 10, max: 60, step: 1 },
  ],
  run: (input, opts, ctx) => runB(input.id, () => imagesToVideo(input.files ?? [], {
    secondsPerImage: boundedNumber(opts.secondsPerImage, 2, 0.5, 10),
    resolution: RESOLUTION_KEYS.find((r) => r === opts.resolution) ?? '720p',
    fps: Math.round(boundedNumber(opts.fps, 30, 10, 60)),
    fade: Boolean(opts.fade),
  }, ctx)),
});
