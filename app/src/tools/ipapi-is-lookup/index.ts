import MapPin from '~icons/tabler/map-pin-search';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { formatIpapiIs, lookupIpapiIs } from './service';

export const tool = defineNetTool({
  id: 'ipapi-is-lookup',
  template: 'texto',
  category: 'Network',
  icon: MapPin,
  keywords: ['ip', 'lookup', 'ipapi', 'geolocation', 'vpn', 'proxy', 'tor', 'asn', 'localizacao'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/api/ipapi-is.js', license: 'AGPL-3.0' },
  options: [],
  run: async (input, _opts, ctx) => {
    try {
      const data = await lookupIpapiIs(input.text ?? '', { signal: ctx.signal });
      return { id: input.id, status: 'ok', text: formatIpapiIs(data, t('tools.ipapi-is-lookup.result.yes'), t('tools.ipapi-is-lookup.result.no')) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
