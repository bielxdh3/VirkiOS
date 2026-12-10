import VideoOff from '~icons/tabler/volume-off';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { muteVideo } from './service';

export const tool = defineVkTool({
  id: 'mute-video',
  template: 'arquivos',
  category: 'Video',
  icon: VideoOff,
  keywords: ['video', 'mute', 'remove audio', 'silent', 'sound', 'mudo', 'tirar o som', 'sem som'],
  source: snapotter('mute-video'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video'],
  options: [],
  run: (input, _opts, ctx) => runB(input.id, () => muteVideo(input.file!, ctx)),
});
