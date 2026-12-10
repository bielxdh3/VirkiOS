import AudioWaveform from '~icons/tabler/wave-sine';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { normalizeAudio } from './service';

export const tool = defineVkTool({
  id: 'normalize-audio',
  template: 'arquivos',
  category: 'Audio',
  icon: AudioWaveform,
  keywords: ['audio', 'normalize', 'loudness', 'lufs', 'loudnorm', 'podcast', 'normalizar', 'volume'],
  source: snapotter('normalize-audio'),
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio'],
  options: [{ kind: 'number', key: 'target', default: -16, min: -30, max: -5, step: 1, unit: 'LUFS' }],
  run: (input, opts, ctx) => runB(input.id, () => normalizeAudio(input.file!, { targetLufs: boundedNumber(opts.target, -16, -30, -5) }, ctx)),
});
