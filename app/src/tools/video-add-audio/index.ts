import MusicPlus from '~icons/tabler/music-plus';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { MEDIA_ERRORS, VIDEO_ACCEPT, boundedNumber, failure, parseTime, runMedia } from '../_omni-utils/video-run';
import { addAudioToVideo } from './service';
import type { AddAudioOptions } from './service';

const ZERO = '00:00:00';

export const tool = defineVkTool({
  id: 'video-add-audio',
  template: 'arquivos',
  category: 'Video',
  icon: MusicPlus,
  keywords: ['video', 'audio', 'música', 'trilha', 'som', 'add audio'],
  source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/video/add-audio', license: 'MIT' },
  accept: VIDEO_ACCEPT,
  preview: 'video',
  engine: 'ffmpeg',
  errors: [...MEDIA_ERRORS, 'audio-missing', 'time-format'],
  options: [
    { kind: 'secondFile', key: 'audio', accept: 'audio/*' },
    { kind: 'segmented', key: 'mode', values: ['replace', 'mix'], default: 'replace' },
    { kind: 'checkbox', key: 'loop', default: true },
    { kind: 'number', key: 'volume', default: 100, min: 0, max: 200, step: 1, unit: '%' },
    { kind: 'select', key: 'timingMode', values: ['default', 'start', 'end', 'startEnd'], default: 'default' },
    { kind: 'text', key: 'startTime', default: ZERO },
    { kind: 'text', key: 'endTime', default: ZERO },
  ],
  run: async (input, opts, ctx) => {
    const audio = opts.audio;
    if (!(audio instanceof File)) {
      return failure(input.id, 'audio-missing');
    }
    // Both time fields are always on screen: only the ones the chosen timing names count.
    const timing = String(opts.timingMode);
    const startTime = timing === 'start' || timing === 'startEnd' ? String(opts.startTime) : ZERO;
    const endTime = timing === 'end' || timing === 'startEnd' ? String(opts.endTime) : ZERO;
    const start = parseTime(startTime);
    const end = parseTime(endTime);
    if (start === null || end === null || (end > 0 && end <= start)) {
      return failure(input.id, 'time-format');
    }
    const options: AddAudioOptions = {
      mode: opts.mode as AddAudioOptions['mode'],
      volume: boundedNumber(opts.volume, 100, 0, 200),
      loop: Boolean(opts.loop),
      startTime,
      endTime,
    };
    return runMedia(input.id, () => addAudioToVideo(input.file!, audio, options, ctx));
  },
});
