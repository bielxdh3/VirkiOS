import VolumeOff from '~icons/tabler/volume-3';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { removeSilence } from './service';

export const tool = defineVkTool({
  id: 'silence-removal',
  template: 'arquivos',
  category: 'Audio',
  icon: VolumeOff,
  keywords: ['audio', 'silence', 'remove', 'cut', 'pauses', 'silêncio', 'pausas', 'remover'],
  source: snapotter('silence-removal'),
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio'],
  options: [
    { kind: 'number', key: 'threshold', default: -50, min: -80, max: -20, step: 1, unit: 'dB' },
    { kind: 'number', key: 'minSilence', default: 0.5, min: 0.1, max: 5, step: 0.1, unit: 's' },
  ],
  run: (input, opts, ctx) => runB(input.id, () => removeSilence(input.file!, { thresholdDb: boundedNumber(opts.threshold, -50, -80, -20), minSilenceS: boundedNumber(opts.minSilence, 0.5, 0.1, 5) }, ctx)),
});
