import { NetError, fetchTimeout, isIPv4, isIPv6, type FetchLike } from '../_net-utils/net';
import { lookupIpapiIs } from '../ipapi-is-lookup/service';

export { findMyIp, formatMyIp };
export type { MyIp };

interface MyIp {
  ipv4: string | null;
  ipv6: string | null;
  /** Place and owner of the first address, from ipapi.is (a bonus: null when it did not answer). */
  details: { country?: string; city?: string; asn?: string } | null;
}

async function ipify(host: string, check: (ip: string) => boolean, opts: { fetchFn?: FetchLike; signal?: AbortSignal }): Promise<string | null> {
  try {
    const response = await fetchTimeout(`https://${host}/?format=json`, { timeoutMs: 6000, ...opts });
    const ip = ((await response.json()) as { ip?: string }).ip;
    return ip && check(ip) ? ip : null;
  }
  catch (error) {
    if (opts.signal?.aborted) {
      throw error;
    }
    return null;
  }
}

/** Your public IPv4 and IPv6 as ipify sees them (each can be missing when you have none). */
async function findMyIp(opts: { fetchFn?: FetchLike; signal?: AbortSignal } = {}): Promise<MyIp> {
  const [ipv4, ipv6] = await Promise.all([ipify('api4.ipify.org', isIPv4, opts), ipify('api6.ipify.org', isIPv6, opts)]);
  if (!ipv4 && !ipv6) {
    throw new NetError('network', 'ipify answered nothing');
  }
  let details: MyIp['details'] = null;
  try {
    const d = await lookupIpapiIs((ipv4 ?? ipv6) as string, opts);
    details = {
      country: typeof d.country === 'string' ? d.country : d.location?.country,
      city: d.city ?? d.location?.city,
      asn: typeof d.asn === 'string' ? d.asn : d.asn?.asn !== undefined ? `AS${d.asn.asn}${d.asn.org ? ` ${d.asn.org}` : ''}` : undefined,
    };
  }
  catch (error) {
    if (opts.signal?.aborted) {
      throw error;
    }
  }
  return { ipv4, ipv6, details };
}

function formatMyIp(r: MyIp, none: string): string {
  return [
    `IPv4: ${r.ipv4 ?? none}`,
    `IPv6: ${r.ipv6 ?? none}`,
    ...(r.details ? [r.details.country && `Country: ${r.details.country}`, r.details.city && `City: ${r.details.city}`, r.details.asn && `Network: ${r.details.asn}`] : []),
  ].filter(Boolean).join('\n');
}
