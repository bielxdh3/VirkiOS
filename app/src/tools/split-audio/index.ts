import ArrowsSplit from '~icons/tabler/arrows-split';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { MAX_PARTS, splitAudio } from './service';

export const tool = defineVkTool({
  id: 'split-audio',
  template: 'arquivos',
  category: 'Audio',
  icon: ArrowsSplit,
  keywords: ['audio', 'split', 'cut', 'parts', 'chunks', 'dividir', 'partes', 'zip', 'cortar'],
  source: snapotter('split-audio'),
  accept: AUDIO_ACCEPT,
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio', 'no-length', 'nothing-to-split', 'too-many-parts'],
  options: [
    { kind: 'segmented', key: 'mode', values: ['time', 'parts'], default: 'time' },
    { kind: 'number', key: 'segment', default: 60, min: 1, max: 3600, step: 1, unit: 's' },
    { kind: 'number', key: 'parts', default: 2, min: 2, max: MAX_PARTS, step: 1 },
  ],
  run: (input, opts, ctx) => runB(input.id, () => splitAudio(input.file!, opts.mode === 'parts'
    ? { mode: 'parts', parts: Math.round(boundedNumber(opts.parts, 2, 2, MAX_PARTS)) }
    : { mode: 'time', segmentS: boundedNumber(opts.segment, 60, 1, 3600) }, ctx)),
});
