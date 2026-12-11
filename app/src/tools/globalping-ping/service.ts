import { runGlobalping, type GlobalpingProbe, type GlobalpingType } from '../_net-utils/globalping';
import { NetError, isDomain, isIP, normalizeHost, type FetchLike } from '../_net-utils/net';

export { measureFrom, formatProbes, probeLabel };

/** The host a person typed, checked: a domain or a public-looking IP. */
function cleanTarget(input: string): string {
  const host = normalizeHost(input);
  if (!host || !(isDomain(host) || isIP(host))) {
    throw new NetError('invalid-input', `Not a domain or IP: ${input}`);
  }
  return host;
}

async function measureFrom(type: GlobalpingType, input: string, countries: string[], opts: { fetchFn?: FetchLike; signal?: AbortSignal; pollMs?: number } = {}) {
  const target = cleanTarget(input);
  const measurementOptions = type === 'ping' ? { packets: 4 } : type === 'mtr' ? { protocol: 'ICMP', port: 80 } : { request: { method: 'HEAD', path: '/', host: target } };
  const probes = await runGlobalping(type, target, countries, { ...opts, measurementOptions });
  return { target, probes };
}

function probeLabel(probe: GlobalpingProbe): string {
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  let country = probe.country;
  try {
    country = names.of(probe.country) ?? probe.country;
  }
  catch { /* keep the code */ }
  return [probe.city && `${probe.city},`, country, probe.network && `(${probe.network}${probe.asn ? `, AS${probe.asn}` : ''})`].filter(Boolean).join(' ');
}

/** Each probe's own text output under a heading with where it ran. */
function formatProbes(target: string, probes: GlobalpingProbe[]): string {
  return [target, ...probes.map((p) => `\n== ${probeLabel(p)} [${p.status}]\n${p.rawOutput.trim()}`)].join('\n');
}
