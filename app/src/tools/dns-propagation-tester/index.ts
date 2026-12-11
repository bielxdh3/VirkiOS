import World from '~icons/tabler/world-search';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { checkPropagation, formatPropagation } from './service';

export const tool = defineNetTool({
  id: 'dns-propagation-tester',
  template: 'texto',
  category: 'Network',
  icon: World,
  keywords: ['dns', 'propagation', 'propagacao', 'resolvers', 'doh', 'a record', 'mx', 'ns', 'txt', 'cname'],
  source: { original: null, license: 'GPL-3.0' },
  options: [
    { kind: 'select', key: 'type', default: 'A', values: ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA', 'CAA'] },
  ],
  run: async (input, opts, ctx) => {
    if (!(input.text ?? '').trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      const result = await checkPropagation(input.text ?? '', String(opts.type ?? 'A'), { signal: ctx.signal });
      const label = (key: string, params?: Record<string, unknown>) => t(`tools.dns-propagation-tester.result.${key}`, params ?? {});
      return { id: input.id, status: 'ok', text: formatPropagation(result, label) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
