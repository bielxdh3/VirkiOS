import Ban from '~icons/tabler/ban';
import { translate as t } from '@/plugins/i18n.plugin';
import { parseCountries } from '../_net-utils/globalping';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { CENSORSHIP_COUNTRIES, checkAccess, formatAccess } from './service';

export const tool = defineNetTool({
  id: 'censorship-check',
  template: 'texto',
  category: 'Network',
  icon: Ban,
  keywords: ['censorship', 'blocked', 'block', 'access', 'country', 'censura', 'bloqueio', 'globalping'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/components/advanced-tools/CensorshipCheck.vue', license: 'AGPL-3.0' },
  options: [{ kind: 'text', key: 'countries', default: CENSORSHIP_COUNTRIES.join(', ') }],
  run: async (input, opts, ctx) => {
    if (!(input.text ?? '').trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      const result = await checkAccess(input.text ?? '', parseCountries(String(opts.countries ?? '')), { signal: ctx.signal });
      return { id: input.id, status: 'ok', text: formatAccess(result, (key) => t(`tools.censorship-check.result.${key}`)) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
