import Route2 from '~icons/tabler/route-2';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { formatRuleTest, runRuleTest } from './service';

export const tool = defineNetTool({
  id: 'rule-test',
  template: 'texto',
  category: 'Network',
  icon: Route2,
  keywords: ['rule', 'proxy', 'vpn', 'split', 'routing', 'cloudflare', 'trace', 'regra', 'rota'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/components/advanced-tools/RuleTest.vue', license: 'AGPL-3.0' },
  noInput: true,
  options: [],
  run: async (input, _opts, ctx) => {
    try {
      const rows = await runRuleTest({ signal: ctx.signal });
      return { id: input.id, status: 'ok', text: formatRuleTest(rows, t('tools.rule-test.result.failed'), (n) => t('tools.rule-test.result.unique', { n })) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
