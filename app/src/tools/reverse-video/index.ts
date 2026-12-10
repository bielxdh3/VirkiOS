import History from '~icons/tabler/history';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { reverseVideo } from './service';

export const tool = defineVkTool({
  id: 'reverse-video',
  template: 'arquivos',
  category: 'Video',
  icon: History,
  keywords: ['video', 'reverse', 'backwards', 'rewind', 'inverter', 'ao contrário', 'reverso'],
  source: snapotter('reverse-video'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video', 'too-long'],
  options: [],
  run: (input, _opts, ctx) => runB(input.id, () => reverseVideo(input.file!, ctx)),
});
