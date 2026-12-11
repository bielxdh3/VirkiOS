import Gauge from '~icons/tabler/brand-speedtest';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { runSpeedTest, SIZES } from './service';

export const tool = defineNetTool({
  id: 'speed-test',
  template: 'texto',
  category: 'Network',
  icon: Gauge,
  keywords: ['speed', 'speedtest', 'bandwidth', 'download', 'upload', 'latency', 'jitter', 'cloudflare', 'velocidade', 'internet'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/composables/use-speedtest.js', license: 'AGPL-3.0' },
  noInput: true,
  options: [{ kind: 'select', key: 'size', default: 'medium', values: Object.keys(SIZES) }],
  run: async (input, opts, ctx) => {
    try {
      const r = await runSpeedTest({ size: String(opts.size ?? 'medium'), signal: ctx.signal, progress: ctx.progress });
      const place = [r.ip, r.country, r.colo].filter(Boolean).join(', ');
      return {
        id: input.id,
        status: 'ok',
        text: [
          t('tools.speed-test.result.download', { v: r.downMbps.toFixed(1) }),
          t('tools.speed-test.result.upload', { v: r.upMbps.toFixed(1) }),
          t('tools.speed-test.result.latency', { v: Math.round(r.latencyMs) }),
          t('tools.speed-test.result.jitter', { v: r.jitterMs.toFixed(1) }),
          place && t('tools.speed-test.result.place', { place }),
        ].filter(Boolean).join('\n'),
      };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
