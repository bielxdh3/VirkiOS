import { NetError, fetchTimeout, isIP, normalizeHost, type FetchLike } from '../_net-utils/net';

export { lookupIpapiIs, formatIpapiIs };

interface IpapiIs {
  ip?: string; rir?: string; error?: string;
  is_bogon?: boolean; is_mobile?: boolean; is_crawler?: boolean; is_datacenter?: boolean; is_tor?: boolean; is_proxy?: boolean; is_vpn?: boolean; is_abuser?: boolean;
  company?: { name?: string; type?: string; domain?: string; abuser_score?: string };
  asn?: { asn?: number; org?: string; route?: string; type?: string };
  location?: { country?: string; country_code?: string; state?: string; city?: string; zip?: string; timezone?: string; latitude?: number; longitude?: number };
  abuse?: { email?: string; name?: string };
}

/** The free ipapi.is lookup. An empty input asks about the visitor's own IP. */
async function lookupIpapiIs(input: string, opts: { fetchFn?: FetchLike; signal?: AbortSignal } = {}): Promise<IpapiIs> {
  const text = input.trim();
  const ip = text ? normalizeHost(text) : '';
  if (text && (!ip || !isIP(ip))) {
    throw new NetError('invalid-input', `Not an IP address: ${input}`);
  }
  const response = await fetchTimeout(`https://api.ipapi.is/${ip ? `?q=${encodeURIComponent(ip)}` : ''}`, { timeoutMs: 8000, ...opts });
  if (!response.ok) {
    throw new NetError('upstream-error', `ipapi.is answered HTTP ${response.status}`);
  }
  const data = (await response.json()) as IpapiIs;
  if (data.error || !data.ip) {
    throw new NetError('no-result', data.error ?? 'No data');
  }
  return data;
}

function formatIpapiIs(d: IpapiIs, yes: string, no: string): string {
  const flag = (v?: boolean) => (v ? yes : no);
  const rows: [string, unknown][] = [
    ['IP', d.ip],
    ['RIR', d.rir],
    ['ASN', d.asn?.asn !== undefined ? `AS${d.asn.asn}` : undefined],
    ['Organization', d.asn?.org],
    ['Route', d.asn?.route],
    ['Network type', d.asn?.type],
    ['Company', d.company?.name],
    ['Company type', d.company?.type],
    ['Country', d.location?.country && `${d.location.country} (${d.location.country_code})`],
    ['Region', d.location?.state],
    ['City', d.location?.city],
    ['Timezone', d.location?.timezone],
    ['Coordinates', d.location?.latitude !== undefined ? `${d.location.latitude}, ${d.location.longitude}` : undefined],
    ['Datacenter', flag(d.is_datacenter)],
    ['VPN', flag(d.is_vpn)],
    ['Proxy', flag(d.is_proxy)],
    ['Tor', flag(d.is_tor)],
    ['Mobile', flag(d.is_mobile)],
    ['Crawler', flag(d.is_crawler)],
    ['Abuser', flag(d.is_abuser)],
    ['Bogon', flag(d.is_bogon)],
    ['Abuse contact', d.abuse?.email],
  ];
  return rows.filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}: ${v}`).join('\n');
}
