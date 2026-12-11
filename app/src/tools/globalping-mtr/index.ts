import Route from '~icons/tabler/route';
import { DEFAULT_COUNTRIES, parseCountries } from '../_net-utils/globalping';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { formatProbes, measureFrom } from './service';

export const tool = defineNetTool({
  id: 'globalping-mtr',
  template: 'texto',
  category: 'Network',
  icon: Route,
  keywords: ['mtr', 'traceroute', 'route', 'hops', 'globalping', 'rota', 'saltos'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/components/advanced-tools/MtrTest.vue', license: 'AGPL-3.0' },
  options: [{ kind: 'text', key: 'countries', default: DEFAULT_COUNTRIES.slice(0, 4).join(', ') }],
  run: async (input, opts, ctx) => {
    if (!(input.text ?? '').trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      const { target, probes } = await measureFrom('mtr', input.text ?? '', parseCountries(String(opts.countries ?? '')), { signal: ctx.signal });
      return { id: input.id, status: 'ok', text: formatProbes(target, probes) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
