import FileMusic from '~icons/tabler/file-music';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, audioResult } from '../_omni-utils/audio';
import { extractAudioFromVideo } from './service';

export const tool = defineVkTool({
  id: 'extract-audio',
  template: 'arquivos',
  category: 'Audio',
  icon: FileMusic,
  keywords: ['extract', 'audio', 'video', 'mp3', 'aac', 'wav', 'extrair áudio', 'vídeo'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/audio/extract-audio',
    license: 'MIT',
  },
  accept: { mime: ['video/*'], ext: [] },
  engine: 'ffmpeg',
  preview: 'audio',
  errors: MEDIA_ERRORS,
  options: [
    { kind: 'segmented', key: 'outputFormat', values: ['aac', 'mp3', 'wav'], default: 'aac' },
  ],
  run: (input, opts, ctx) => audioResult(input.id, () => extractAudioFromVideo(input.file!, { outputFormat: opts.outputFormat as 'aac' | 'mp3' | 'wav' }, ctx)),
});
