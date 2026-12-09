import VectorTriangle from '~icons/tabler/vector-triangle';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB } from '../_media-b/media';
import { stabilizeVideo } from './service';
import type { Stability } from './service';

const STRENGTHS: Stability[] = ['light', 'medium', 'strong'];

export const tool = defineVkTool({
  id: 'stabilize-video',
  template: 'arquivos',
  category: 'Video',
  icon: VectorTriangle,
  keywords: ['video', 'stabilize', 'deshake', 'shaky', 'steady', 'estabilizar', 'tremido', 'tremor'],
  // SnapOtter's route needs libvidstab, which this core lacks; the filter used here is a different one (see service.ts).
  source: { original: null, license: 'GPL-3.0' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video'],
  options: [{ kind: 'segmented', key: 'strength', values: STRENGTHS, default: 'medium' }],
  run: (input, opts, ctx) => runB(input.id, () => stabilizeVideo(input.file!, { strength: STRENGTHS.find((s) => s === opts.strength) ?? 'medium' }, ctx)),
});
