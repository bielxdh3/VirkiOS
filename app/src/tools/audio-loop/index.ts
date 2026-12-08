import Repeat from '~icons/tabler/repeat';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT, MEDIA_ERRORS, audioResult } from '../_omni-utils/audio';
import { loopAudio } from './service';

export const tool = defineVkTool({
  id: 'audio-loop',
  template: 'arquivos',
  category: 'Audio',
  icon: Repeat,
  keywords: ['audio', 'loop', 'repeat', 'repetir', 'áudio'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/audio/loop-audio',
    license: 'MIT',
  },
  accept: AUDIO_ACCEPT,
  engine: 'ffmpeg',
  preview: 'audio',
  errors: MEDIA_ERRORS,
  options: [
    { kind: 'number', key: 'loops', default: 2, min: 1, step: 1 },
  ],
  run: (input, opts, ctx) => audioResult(input.id, () => loopAudio(input.file!, { loops: Math.max(1, Math.floor(Number(opts.loops)) || 1) }, ctx)),
});
