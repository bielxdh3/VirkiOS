import RotateClockwise from '~icons/tabler/rotate-clockwise';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, runMedia } from '../_omni-utils/video-run';
import { rotateVideo } from './service';
import type { RotationAngle } from './service';

export const tool = defineVkTool({
  id: 'video-rotate',
  template: 'arquivos',
  category: 'Video',
  icon: RotateClockwise,
  keywords: ['video', 'rotate', 'girar', 'rotacionar', 'deitado'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/rotate', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: MEDIA_ERRORS,
  options: [{ kind: 'segmented', key: 'rotation', values: ['90', '180', '270'], default: '90' }],
  run: async (input, opts, ctx) => runMedia(input.id, () => rotateVideo(input.file!, { rotation: Number(opts.rotation) as RotationAngle }, ctx)),
});
