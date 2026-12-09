import Music from '~icons/tabler/music';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB } from '../_media-b/media';
import { shiftPitch } from './service';

export const tool = defineVkTool({
  id: 'pitch-shift',
  template: 'arquivos',
  category: 'Audio',
  icon: Music,
  keywords: ['audio', 'pitch', 'semitone', 'tom', 'tonalidade', 'afinação', 'key'],
  // SnapOtter's route uses a filter this core lacks; the code here is its own (see service.ts).
  source: { original: null, license: 'GPL-3.0' },
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio', 'no-shift'],
  options: [{ kind: 'number', key: 'semitones', default: 3, min: -12, max: 12, step: 1 }],
  run: (input, opts, ctx) => runB(input.id, () => shiftPitch(input.file!, { semitones: Math.round(boundedNumber(opts.semitones, 3, -12, 12)) }, ctx)),
});
