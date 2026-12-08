import ArrowsJoin from '~icons/tabler/arrows-join';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT, MEDIA_ERRORS, audioResult } from '../_omni-utils/audio';
import { mergeAudioFiles } from './service';

export const tool = defineVkTool({
  id: 'merge-audio',
  template: 'juntar',
  category: 'Audio',
  icon: ArrowsJoin,
  keywords: ['merge', 'audio', 'join', 'concatenate', 'juntar', 'unir', 'áudio'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/audio/merge-audio',
    license: 'MIT',
  },
  accept: AUDIO_ACCEPT,
  engine: 'ffmpeg',
  preview: 'audio',
  errors: MEDIA_ERRORS,
  options: [
    { kind: 'segmented', key: 'outputFormat', values: ['mp3', 'aac', 'wav'], default: 'mp3' },
  ],
  run: (input, opts, ctx) => audioResult(input.id, () => mergeAudioFiles(input.files!, { outputFormat: opts.outputFormat as 'mp3' | 'aac' | 'wav' }, ctx)),
});
