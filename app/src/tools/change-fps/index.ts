import Speedtest from '~icons/tabler/brand-speedtest';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT, boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { changeFps } from './service';

export const tool = defineVkTool({
  id: 'change-fps',
  template: 'arquivos',
  category: 'Video',
  icon: Speedtest,
  keywords: ['video', 'fps', 'frame rate', 'frames per second', 'quadros', 'taxa de quadros'],
  source: snapotter('change-fps'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-video'],
  options: [{ kind: 'number', key: 'fps', default: 30, min: 1, max: 120, step: 1 }],
  run: (input, opts, ctx) => runB(input.id, () => changeFps(input.file!, { fps: boundedNumber(opts.fps, 30, 1, 120) }, ctx)),
});
