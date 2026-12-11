import Dns from '~icons/tabler/server-2';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { formatResolvers, resolveEverywhere } from './service';

export const tool = defineNetTool({
  id: 'dns-resolver',
  template: 'texto',
  category: 'Network',
  icon: Dns,
  keywords: ['dns', 'resolver', 'resolvers', 'doh', 'country', 'google', 'cloudflare', 'alidns', 'resolvedor'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/api/dns-resolver.js', license: 'AGPL-3.0' },
  options: [{ kind: 'select', key: 'type', default: 'A', values: ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT'] }],
  run: async (input, opts, ctx) => {
    if (!(input.text ?? '').trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      const result = await resolveEverywhere(input.text ?? '', String(opts.type ?? 'A'), { signal: ctx.signal });
      return { id: input.id, status: 'ok', text: formatResolvers(result, t('tools.dns-resolver.result.failed')) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
