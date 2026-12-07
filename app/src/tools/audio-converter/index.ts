import Transform from '~icons/tabler/transform';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT, MEDIA_ERRORS, audioResult } from '../_omni-utils/audio';
import { AUDIO_FORMATS, convertAudio } from './service';
import type { AudioFormat } from './service';

export const tool = defineVkTool({
  id: 'audio-converter',
  template: 'arquivos',
  category: 'Audio',
  icon: Transform,
  keywords: ['audio', 'converter', 'mp3', 'wav', 'ogg', 'flac', 'aac', 'converter áudio', 'formato'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/converters/audio-converter',
    license: 'MIT',
  },
  accept: AUDIO_ACCEPT,
  engine: 'ffmpeg',
  preview: 'audio',
  errors: MEDIA_ERRORS,
  options: [
    { kind: 'select', key: 'outputFormat', values: Object.keys(AUDIO_FORMATS), default: 'mp3' },
  ],
  run: (input, opts, ctx) => audioResult(input.id, () => convertAudio(input.file!, { outputFormat: opts.outputFormat as AudioFormat }, ctx), input.file),
});
