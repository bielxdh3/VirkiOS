import Volume2 from '~icons/tabler/volume-2';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { boundedNumber } from '../_omni-utils/video-run';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { adjustVolume } from './service';
import type { VolumeUnit } from './service';

export const tool = defineVkTool({
  id: 'volume-adjust',
  template: 'arquivos',
  category: 'Audio',
  icon: Volume2,
  keywords: ['audio', 'volume', 'louder', 'quieter', 'gain', 'aumentar', 'diminuir', 'som', 'decibel'],
  source: snapotter('volume-adjust'),
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio'],
  options: [
    // Changing the unit also sets a sensible amount for it, so "3" is never read as 3 percent.
    { kind: 'segmented', key: 'unit', values: ['db', 'percent'], default: 'db', sets: (unit: string) => ({ amount: unit === 'percent' ? 150 : 3 }) },
    { kind: 'number', key: 'amount', default: 3, min: -30, max: 400, step: 1 },
  ],
  run: (input, opts, ctx) => {
    const unit: VolumeUnit = opts.unit === 'percent' ? 'percent' : 'db';
    const amount = unit === 'db' ? boundedNumber(opts.amount, 3, -30, 30) : boundedNumber(opts.amount, 150, 0, 400);
    return runB(input.id, () => adjustVolume(input.file!, { unit, amount }, ctx));
  },
});
