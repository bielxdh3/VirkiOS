import World from '~icons/tabler/world';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult } from '../_net-utils/net';
import { findMyIp, formatMyIp } from './service';

export const tool = defineNetTool({
  id: 'my-ip',
  template: 'texto',
  category: 'Network',
  icon: World,
  keywords: ['my', 'ip', 'address', 'ipv4', 'ipv6', 'ipify', 'meu', 'endereco'],
  source: { original: 'https://github.com/CorentinTh/it-tools/tree/main/src/tools/ip-address-inspector', license: 'GPL-3.0' },
  noInput: true,
  live: true,
  options: [],
  run: async (input, _opts, ctx) => {
    try {
      return { id: input.id, status: 'ok', text: formatMyIp(await findMyIp({ signal: ctx.signal }), t('tools.my-ip.result.none')) };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
