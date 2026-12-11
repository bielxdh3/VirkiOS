import FileSearch from '~icons/tabler/file-search';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { formatRdap, lookupRdap } from './service';

export const tool = defineNetTool({
  id: 'rdap-whois',
  template: 'texto',
  category: 'Network',
  icon: FileSearch,
  keywords: ['whois', 'rdap', 'domain', 'registrar', 'asn', 'ip', 'owner', 'dominio', 'registro'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/api/get-whois.js', license: 'AGPL-3.0' },
  options: [],
  run: async (input, _opts, ctx) => {
    if (!(input.text ?? '').trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      return { id: input.id, status: 'ok', text: formatRdap(await lookupRdap(input.text ?? '', { signal: ctx.signal })) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
