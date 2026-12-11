import History from '~icons/tabler/history';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { formatAsnHistory, lookupAsnHistory } from './service';

export const tool = defineNetTool({
  id: 'asn-history',
  template: 'texto',
  category: 'Network',
  icon: History,
  keywords: ['asn', 'bgp', 'history', 'prefix', 'ripestat', 'routing', 'historico', 'rota'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/api/asn-history.js', license: 'AGPL-3.0' },
  options: [],
  run: async (input, _opts, ctx) => {
    if (!(input.text ?? '').trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      return { id: input.id, status: 'ok', text: formatAsnHistory(await lookupAsnHistory(input.text ?? '', { signal: ctx.signal })) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
