import Sparkles from '~icons/tabler/sparkles';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { reduceNoise } from './service';
import type { NoiseStrength } from './service';

const STRENGTHS: NoiseStrength[] = ['light', 'medium', 'strong'];

export const tool = defineVkTool({
  id: 'noise-reduction',
  template: 'arquivos',
  category: 'Audio',
  icon: Sparkles,
  keywords: ['audio', 'noise', 'denoise', 'hiss', 'background', 'ruído', 'chiado', 'limpar'],
  source: snapotter('noise-reduction'),
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio'],
  options: [{ kind: 'segmented', key: 'strength', values: STRENGTHS, default: 'medium' }],
  run: (input, opts, ctx) => runB(input.id, () => reduceNoise(input.file!, { strength: STRENGTHS.find((s) => s === opts.strength) ?? 'medium' }, ctx)),
});
