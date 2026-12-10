import Waves from '~icons/tabler/wave-saw-tool';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { fadeAudio } from './service';

export const tool = defineVkTool({
  id: 'fade-audio',
  template: 'arquivos',
  category: 'Audio',
  icon: Waves,
  keywords: ['audio', 'fade', 'fade in', 'fade out', 'entrada', 'saída', 'suavizar'],
  source: snapotter('fade-audio'),
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio', 'fade-none', 'no-length'],
  options: [
    { kind: 'number', key: 'fadeIn', default: 1, min: 0, max: 30, step: 0.5, unit: 's' },
    { kind: 'number', key: 'fadeOut', default: 1, min: 0, max: 30, step: 0.5, unit: 's' },
  ],
  run: (input, opts, ctx) => runB(input.id, () => fadeAudio(input.file!, { fadeIn: boundedNumber(opts.fadeIn, 1, 0, 30), fadeOut: boundedNumber(opts.fadeOut, 1, 0, 30) }, ctx)),
});
