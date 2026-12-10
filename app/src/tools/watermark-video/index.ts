import Letters from '~icons/tabler/letter-case';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT, boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, POSITIONS, runB, snapotter } from '../_media-b/media';
import { watermarkVideo } from './service';

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export const tool = defineVkTool({
  id: 'watermark-video',
  template: 'arquivos',
  category: 'Video',
  icon: Letters,
  keywords: ['video', 'watermark', 'logo', 'text', 'overlay', 'marca d\'água', 'marca dagua', 'texto', 'logotipo'],
  source: snapotter('watermark-video'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video', 'text-missing', 'image-missing'],
  options: [
    { kind: 'segmented', key: 'mode', values: ['text', 'image'], default: 'text' },
    { kind: 'text', key: 'text', default: '' },
    { kind: 'secondFile', key: 'image', accept: 'image/*' },
    { kind: 'select', key: 'position', values: [...POSITIONS], default: 'br' },
    { kind: 'number', key: 'opacity', default: 50, min: 5, max: 100, step: 5, unit: '%' },
  ],
  advanced: [{
    group: 'look',
    icon: Letters,
    options: [
      { kind: 'number', key: 'fontSize', default: 36, min: 8, max: 120, step: 1, unit: 'px' },
      { kind: 'color', key: 'color', default: '#ffffff' },
      { kind: 'number', key: 'imageWidth', default: 20, min: 5, max: 80, step: 5, unit: '%' },
    ],
  }],
  run: (input, opts, ctx) => runB(input.id, () => watermarkVideo(input.file!, {
    mode: opts.mode === 'image' ? 'image' : 'text',
    text: text(opts.text),
    image: opts.image instanceof File ? opts.image : undefined,
    position: POSITIONS.find((p) => p === opts.position) ?? 'br',
    fontSize: Math.round(boundedNumber(opts.fontSize, 36, 8, 120)),
    opacity: boundedNumber(opts.opacity, 50, 5, 100) / 100,
    color: text(opts.color),
    imageWidth: boundedNumber(opts.imageWidth, 20, 5, 80),
  }, ctx)),
});
