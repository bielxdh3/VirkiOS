import Scissors from '~icons/tabler/scissors';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT, MEDIA_ERRORS, audioResult } from '../_omni-utils/audio';
import { trimAudio } from './service';

export const tool = defineVkTool({
  id: 'audio-trim',
  template: 'arquivos',
  category: 'Audio',
  icon: Scissors,
  keywords: ['trim', 'audio', 'cut', 'segment', 'cortar', 'aparar', 'áudio'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/audio/trim',
    license: 'MIT',
  },
  accept: AUDIO_ACCEPT,
  engine: 'ffmpeg',
  preview: 'audio',
  errors: [...MEDIA_ERRORS, 'invalid-time'],
  options: [
    { kind: 'timeRange', key: 'startTime', default: '00:00:00' },
    { kind: 'timeRange', key: 'endTime', default: '00:01:00' },
    { kind: 'segmented', key: 'outputFormat', values: ['mp3', 'aac', 'wav'], default: 'mp3' },
  ],
  run: (input, opts, ctx) => audioResult(input.id, () => trimAudio(input.file!, { startTime: String(opts.startTime), endTime: String(opts.endTime), outputFormat: opts.outputFormat as 'mp3' | 'aac' | 'wav' }, ctx)),
});
