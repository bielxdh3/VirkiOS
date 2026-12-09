import Volume2 from '~icons/tabler/volume-2';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { VIDEO_ACCEPT, boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { normalizeVideoAudio } from './service';

export const tool = defineVkTool({
  id: 'video-loudnorm',
  template: 'arquivos',
  category: 'Video',
  icon: Volume2,
  keywords: ['video', 'normalize', 'loudness', 'lufs', 'audio', 'volume', 'normalizar', 'som do vídeo'],
  source: snapotter('video-loudnorm'),
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio'],
  options: [{ kind: 'number', key: 'target', default: -16, min: -30, max: -5, step: 1, unit: 'LUFS' }],
  run: (input, opts, ctx) => runB(input.id, () => normalizeVideoAudio(input.file!, { targetLufs: boundedNumber(opts.target, -16, -30, -5) }, ctx)),
});
