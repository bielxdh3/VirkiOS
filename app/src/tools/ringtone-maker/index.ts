import BellRinging from '~icons/tabler/bell-ringing';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { makeRingtone } from './service';
import type { RingtoneFormat } from './service';

const FORMATS: RingtoneFormat[] = ['m4r', 'mp3', 'both'];

export const tool = defineVkTool({
  id: 'ringtone-maker',
  template: 'arquivos',
  category: 'Audio',
  icon: BellRinging,
  keywords: ['ringtone', 'm4r', 'iphone', 'android', 'toque', 'celular', 'audio', 'mp3'],
  source: snapotter('ringtone-maker'),
  accept: AUDIO_ACCEPT,
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio', 'start-too-late'],
  options: [
    { kind: 'number', key: 'start', default: 0, min: 0, step: 1, unit: 's' },
    { kind: 'number', key: 'duration', default: 30, min: 1, max: 30, step: 1, unit: 's' },
    { kind: 'checkbox', key: 'fade', default: true },
    { kind: 'segmented', key: 'format', values: FORMATS, default: 'm4r' },
  ],
  run: (input, opts, ctx) => runB(input.id, () => makeRingtone(input.file!, {
    startS: boundedNumber(opts.start, 0, 0, 86400),
    durationS: boundedNumber(opts.duration, 30, 1, 30),
    fade: Boolean(opts.fade),
    format: FORMATS.find((f) => f === opts.format) ?? 'm4r',
  }, ctx)),
});
