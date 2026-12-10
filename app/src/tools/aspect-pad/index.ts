import AspectRatio from '~icons/tabler/aspect-ratio';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { TARGETS, padToAspect } from './service';
import type { TargetKey } from './service';

const TARGET_KEYS = Object.keys(TARGETS) as TargetKey[];

export const tool = defineVkTool({
  id: 'aspect-pad',
  template: 'arquivos',
  category: 'Video',
  icon: AspectRatio,
  keywords: ['video', 'aspect ratio', 'pad', 'bars', 'letterbox', 'vertical', 'proporção', 'barras', 'tarja', 'stories'],
  source: snapotter('aspect-pad'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video'],
  options: [
    { kind: 'select', key: 'target', values: TARGET_KEYS, default: '9:16' },
    { kind: 'color', key: 'color', default: '#000000' },
  ],
  run: (input, opts, ctx) => runB(input.id, () => padToAspect(input.file!, { target: TARGET_KEYS.find((t) => t === opts.target) ?? '9:16', color: String(opts.color) }, ctx)),
});
