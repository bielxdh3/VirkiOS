import Blur from '~icons/tabler/blur';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT, boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { TARGETS } from '../aspect-pad/service';
import type { TargetKey } from '../aspect-pad/service';
import { blurPad } from './service';

const TARGET_KEYS = Object.keys(TARGETS) as TargetKey[];

export const tool = defineVkTool({
  id: 'blur-pad',
  template: 'arquivos',
  category: 'Video',
  icon: Blur,
  keywords: ['video', 'blur', 'background', 'pad', 'vertical', 'aspect ratio', 'desfoque', 'fundo', 'borrado', 'stories', 'reels'],
  source: snapotter('blur-pad'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video'],
  options: [
    { kind: 'select', key: 'target', values: TARGET_KEYS, default: '9:16' },
    { kind: 'number', key: 'blur', default: 20, min: 2, max: 50, step: 1 },
  ],
  run: (input, opts, ctx) => runB(input.id, () => blurPad(input.file!, { target: TARGET_KEYS.find((t) => t === opts.target) ?? '9:16', blur: boundedNumber(opts.blur, 20, 2, 50) }, ctx)),
});
