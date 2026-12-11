import Shield from '~icons/tabler/shield-off';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineNetTool, errorResult, isIsolated } from '../_net-utils/net';
import { ADBLOCK_PROBE_GROUPS } from './probes';
import { blockingLayer, buildPlan, COSMETIC_BAITS, isBaitHidden, probeRequest, runWithConcurrency, tally, type ProbeStatus } from './service';

const SCOPES = ['all', ...ADBLOCK_PROBE_GROUPS.map((g) => g.id)];

/** Puts the bait elements on the page, waits a moment for a blocker to hide them, and reports which were hidden. */
async function cosmeticStatus(id: string): Promise<ProbeStatus> {
  const bait = COSMETIC_BAITS[id];
  if (!bait) {
    return 'unknown';
  }
  const el = document.createElement(bait.tag);
  el.className = bait.className;
  Object.entries(bait.attrs).forEach(([k, v]) => el.setAttribute(k, v));
  el.style.cssText = 'position:absolute;left:-9999px;top:0;width:300px;height:50px;';
  el.textContent = ' ';
  document.body.appendChild(el);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const style = getComputedStyle(el);
  const hidden = isBaitHidden({ connected: el.isConnected, offsetHeight: el.offsetHeight, display: style.display, visibility: style.visibility });
  el.remove();
  return hidden ? 'blocked' : 'open';
}

export const tool = defineNetTool({
  id: 'adblock-test',
  template: 'texto',
  category: 'Network',
  icon: Shield,
  keywords: ['adblock', 'ads', 'tracker', 'blocker', 'ublock', 'pihole', 'anuncios', 'rastreadores', 'bloqueador'],
  source: { original: 'https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/utils/features/adblock-test.js', license: 'AGPL-3.0' },
  noInput: true,
  errors: ['isolated'],
  options: [{ kind: 'select', key: 'scope', default: 'all', values: SCOPES }],
  run: async (input, opts, ctx) => {
    if (isIsolated()) {
      return { id: input.id, status: 'error', error: { code: 'isolated' } };
    }
    try {
      const plan = buildPlan(ADBLOCK_PROBE_GROUPS, String(opts.scope ?? 'all'));
      const statuses = new Map<string, ProbeStatus>();
      let done = 0;
      const tasks = plan.map((item) => async () => {
        if (ctx.signal.aborted) {
          return;
        }
        statuses.set(item.id, item.kind === 'cosmetic' ? await cosmeticStatus(item.target) : await probeRequest(item.url!));
        ctx.progress(++done / plan.length);
      });
      await runWithConcurrency(tasks, 24);
      if (ctx.signal.aborted) {
        return { id: input.id, status: 'ok', text: '' };
      }
      const of = (pred: (kind: string) => boolean) => tally(plan.filter((p) => pred(p.kind)).map((p) => statuses.get(p.id) ?? 'unknown'));
      const requests = of((k) => k !== 'cosmetic');
      const cosmetic = of((k) => k === 'cosmetic');
      const layer = blockingLayer(requests, cosmetic);
      const lines: string[] = [];
      if (requests.total) {
        lines.push(t('tools.adblock-test.result.requests', { blocked: requests.blocked, open: requests.open, unknown: requests.unknown, score: requests.score ?? 0 }));
      }
      if (cosmetic.total) {
        lines.push(t('tools.adblock-test.result.cosmetic', { blocked: cosmetic.blocked, total: cosmetic.total }));
      }
      lines.push(t(`tools.adblock-test.result.layer-${layer ?? 'unknown'}`), '');
      for (const g of ADBLOCK_PROBE_GROUPS.filter((x) => plan.some((p) => p.groupId === x.id))) {
        lines.push(`== ${t(`tools.adblock-test.groups.${g.id}`)}`);
        for (const v of g.vendors) {
          const mine = plan.filter((p) => p.groupId === g.id && p.vendorId === v.id).map((p) => statuses.get(p.id) ?? 'unknown');
          const c = tally(mine);
          lines.push(`${v.name ?? v.id}: ${t('tools.adblock-test.result.vendor', { blocked: c.blocked, total: c.total })}`);
        }
        lines.push('');
      }
      return { id: input.id, status: 'ok', text: lines.join('\n').trim() };
    }
    catch (error) {
      return errorResult(input.id, error, ctx.signal);
    }
  },
});
