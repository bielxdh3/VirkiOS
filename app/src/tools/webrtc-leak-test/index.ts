import Plug from '~icons/tabler/plug-connected';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult, fetchTimeout } from '../_net-utils/net';
import { gatherFromServer, natTypeOf, STUN_SERVERS, summarize } from './service';

async function webIp(signal: AbortSignal): Promise<string | null> {
  try {
    const r = await fetchTimeout('https://api4.ipify.org?format=json', { timeoutMs: 6000, signal });
    return ((await r.json()) as { ip?: string }).ip ?? null;
  }
  catch {
    return null;
  }
}

export const tool = defineNetTool({
  id: 'webrtc-leak-test',
  template: 'texto',
  category: 'Network',
  icon: Plug,
  keywords: ['webrtc', 'leak', 'stun', 'ip', 'vpn', 'nat', 'vazamento'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/components/WebRtcTest.vue', license: 'AGPL-3.0' },
  noInput: true,
  options: [],
  run: async (input, _opts, ctx) => {
    try {
      const [results, web] = await Promise.all([Promise.all(STUN_SERVERS.map((s) => gatherFromServer(s))), webIp(ctx.signal)]);
      const { webrtcIps, verdict } = summarize(results, web);
      const lines = results.map((r) => (r.publicIp
        ? `${r.server}: ${r.publicIp} (${t(`tools.webrtc-leak-test.nat.${natTypeOf(r.type ?? '')}`)})`
        : `${r.server}: ${t(`tools.webrtc-leak-test.result.${r.failed ?? 'timeout'}`)}`));
      const local = [...new Set(results.flatMap((r) => r.hostAddresses))];
      return {
        id: input.id,
        status: 'ok',
        text: [
          ...lines,
          '',
          web ? t('tools.webrtc-leak-test.result.webIp', { ip: web }) : t('tools.webrtc-leak-test.result.noWebIp'),
          local.length ? t('tools.webrtc-leak-test.result.local', { ips: local.join(', ') }) : '',
          t(`tools.webrtc-leak-test.verdict.${verdict}`, { ips: webrtcIps.join(', ') }),
        ].filter((l, i, a) => l !== '' || (i > 0 && a[i - 1] !== '')).join('\n'),
      };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
