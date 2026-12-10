import ChartBar from '~icons/tabler/chart-bar';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { makeWaveform } from './service';

export const tool = defineVkTool({
  id: 'waveform-image',
  template: 'arquivos',
  category: 'Audio',
  icon: ChartBar,
  keywords: ['audio', 'waveform', 'wave', 'image', 'png', 'onda', 'forma de onda', 'imagem'],
  source: snapotter('waveform-image'),
  accept: AUDIO_ACCEPT,
  preview: 'image',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio'],
  options: [
    { kind: 'number', key: 'width', default: 1024, min: 256, max: 3840, step: 1, unit: 'px' },
    { kind: 'number', key: 'height', default: 256, min: 64, max: 1080, step: 1, unit: 'px' },
    { kind: 'color', key: 'color', default: '#4f46e5' },
  ],
  run: (input, opts, ctx) => runB(input.id, () => makeWaveform(input.file!, {
    width: Math.round(boundedNumber(opts.width, 1024, 256, 3840)),
    height: Math.round(boundedNumber(opts.height, 256, 64, 1080)),
    color: String(opts.color),
  }, ctx)),
});
