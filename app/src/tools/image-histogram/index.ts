import ChartHistogram from '~icons/tabler/chart-histogram';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { pick } from '../_image-kit/options';
import { newName, readPixels, UnreadableError, writePixels } from '../_image-kit/raster';
import { computeHistogram, drawHistogram, histogramStats } from './service';
import type { ChannelStats } from './service';

const MODES = ['rgb', 'luminance'] as const;
const line = (label: string, s: ChannelStats) => `${label}: min ${s.min}, max ${s.max}, mean ${s.mean}, median ${s.median}`;

export const tool = defineVkTool({
  id: 'image-histogram',
  template: 'visual',
  category: 'Images',
  icon: ChartHistogram,
  keywords: ['histogram', 'levels', 'exposure', 'channels', 'luminance', 'histograma', 'níveis', 'exposição', 'canais'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/histogram.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  live: true,
  errors: ['unreadable'],
  options: [{ kind: 'segmented', key: 'mode', values: [...MODES], default: 'rgb' }],
  run: async (input, opts) => {
    try {
      const h = computeHistogram(await readPixels(input.file!));
      const stats = histogramStats(h);
      const blob = await writePixels(drawHistogram(h, pick(opts.mode, MODES)), 'image/png');
      const name = newName(input.file!.name, '-histogram', blob.type);
      const report = [`pixels: ${stats.count}`, line('red', stats.red), line('green', stats.green), line('blue', stats.blue), line('luminance', stats.luma)].join('\n');
      return { id: input.id, status: 'ok', blob: new File([blob], name, { type: blob.type }), name, text: report };
    }
    catch (error) {
      if (error instanceof UnreadableError) {
        return { id: input.id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
