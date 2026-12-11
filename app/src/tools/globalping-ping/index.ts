import Radar from '~icons/tabler/radar-2';
import { DEFAULT_COUNTRIES } from '../_net-utils/globalping';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { parseCountries } from '../_net-utils/globalping';
import { formatProbes, measureFrom } from './service';

export const tool = defineNetTool({
  id: 'globalping-ping',
  template: 'texto',
  category: 'Network',
  icon: Radar,
  keywords: ['ping', 'latency', 'worldwide', 'globalping', 'latencia', 'mundo', 'icmp'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/composables/use-globalping-measurement.js', license: 'AGPL-3.0' },
  options: [{ kind: 'text', key: 'countries', default: DEFAULT_COUNTRIES.join(', ') }],
  run: async (input, opts, ctx) => {
    if (!(input.text ?? '').trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      const { target, probes } = await measureFrom('ping', input.text ?? '', parseCountries(String(opts.countries ?? '')), { signal: ctx.signal });
      return { id: input.id, status: 'ok', text: formatProbes(target, probes) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
