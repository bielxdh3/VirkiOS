import Stethoscope from '~icons/tabler/server-bolt';
import { translate as t } from '@/plugins/i18n.plugin';
import { RECORD_TYPES } from '../_net-utils/doh';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { formatDnsTest, testDns } from './service';

export const tool = defineNetTool({
  id: 'dns-tester',
  template: 'texto',
  category: 'Network',
  icon: Stethoscope,
  keywords: ['dns', 'test', 'doh', 'dnssec', 'cloudflare', 'google', 'resolve', 'ptr', 'reverse'],
  source: { original: null, license: 'GPL-3.0' },
  options: [
    { kind: 'select', key: 'provider', default: 'cloudflare', values: ['cloudflare', 'google', 'dnssb', 'alidns'] },
    { kind: 'select', key: 'type', default: 'A', values: [...RECORD_TYPES] },
  ],
  run: async (input, opts, ctx) => {
    if (!(input.text ?? '').trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      const result = await testDns(input.text ?? '', String(opts.type ?? 'A'), String(opts.provider ?? 'cloudflare'), { signal: ctx.signal });
      return { id: input.id, status: 'ok', text: formatDnsTest(result, (key) => t(`tools.dns-tester.result.${key}`)) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
