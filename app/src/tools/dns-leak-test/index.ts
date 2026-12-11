import Droplet from '~icons/tabler/droplet-search';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { runDnsLeakTest, summarizeLeaks } from './service';

export const tool = defineNetTool({
  id: 'dns-leak-test',
  template: 'texto',
  category: 'Network',
  icon: Droplet,
  keywords: ['dns', 'leak', 'vpn', 'resolver', 'privacy', 'vazamento', 'privacidade'],
  source: { original: 'https://github.com/jason5ng32/MyIP/tree/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/utils/dnsleaks', license: 'AGPL-3.0' },
  noInput: true,
  options: [],
  run: async (input, _opts, ctx) => {
    try {
      const rows = await runDnsLeakTest({ signal: ctx.signal });
      const { resolvers, orgs } = summarizeLeaks(rows);
      const lines = rows.map((r) => (r.failed ? `${r.provider}: ${t('tools.dns-leak-test.result.failed')}` : `${r.provider}: ${r.ip}${r.org || r.country ? ` (${[r.org, r.country].filter(Boolean).join(', ')})` : ''}`));
      lines.push('', t('tools.dns-leak-test.result.summary', { n: resolvers.length, orgs: orgs.join(', ') || '-' }));
      return { id: input.id, status: 'ok', text: lines.join('\n') };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
