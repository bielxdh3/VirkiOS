import History from '~icons/tabler/history';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { reverseAudio } from './service';

export const tool = defineVkTool({
  id: 'reverse-audio',
  template: 'arquivos',
  category: 'Audio',
  icon: History,
  keywords: ['audio', 'reverse', 'backwards', 'inverter', 'ao contrário', 'reverso'],
  source: snapotter('reverse-audio'),
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio', 'too-long'],
  options: [],
  run: (input, _opts, ctx) => runB(input.id, () => reverseAudio(input.file!, ctx)),
});
