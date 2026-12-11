import Wifi from '~icons/tabler/wifi';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult, isIsolated } from '../_net-utils/net';
import { DEFAULT_SITES, formatConnectivity, parseSites, runConnectivity } from './service';

export const tool = defineNetTool({
  id: 'connectivity-test',
  template: 'texto',
  category: 'Network',
  icon: Wifi,
  keywords: ['connectivity', 'reachable', 'blocked', 'latency', 'websites', 'google', 'github', 'conectividade', 'sites', 'acesso'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/components/ConnectivityTest.vue', license: 'AGPL-3.0' },
  errors: ['isolated'],
  options: [{ kind: 'select', key: 'rounds', default: '1', values: ['1', '3', '5'] }],
  run: async (input, opts, ctx) => {
    if (isIsolated()) {
      return { id: input.id, status: 'error', error: { code: 'isolated' } };
    }
    try {
      const urls = parseSites(input.text ?? '');
      const results = await runConnectivity(urls.length ? urls : DEFAULT_SITES, Number(opts.rounds) || 1, { signal: ctx.signal });
      if (ctx.signal.aborted) {
        return { id: input.id, status: 'ok', text: '' };
      }
      return {
        id: input.id,
        status: 'ok',
        text: formatConnectivity(results, {
          ok: t('tools.connectivity-test.result.ok'),
          failed: t('tools.connectivity-test.result.failed'),
          summary: (ok, total) => t('tools.connectivity-test.result.summary', { ok, total }),
        }),
      };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
