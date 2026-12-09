import ShieldCheck from '~icons/tabler/shield-check';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { cleanVideoMetadata } from './service';

export const tool = defineVkTool({
  id: 'video-metadata',
  template: 'arquivos',
  category: 'Video',
  icon: ShieldCheck,
  keywords: ['video', 'metadata', 'strip', 'privacy', 'gps', 'exif', 'clean', 'remove', 'metadados', 'privacidade', 'localização'],
  source: snapotter('video-metadata'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video'],
  options: [],
  run: (input, _opts, ctx) => runB(input.id, () => cleanVideoMetadata(input.file!, ctx)),
});
