import { NetError, fetchTimeout, isIP, normalizeHost, type FetchLike } from '../_net-utils/net';

export { lookupIpapiIs, formatIpapiIs };

/** The free tier answers a short flat object; the keyed API answers nested ones. Both are read. */
interface IpapiIs {
  ip?: string; rir?: string; error?: string; hostname?: string; timezone?: string;
  is_bogon?: boolean; is_mobile?: boolean; is_crawler?: boolean; is_datacenter?: boolean; is_tor?: boolean; is_proxy?: boolean; is_vpn?: boolean; is_abuser?: boolean;
  company?: string | { name?: string; type?: string; domain?: string; abuser_score?: string };
  asn?: string | { asn?: number; org?: string; route?: string; type?: string };
  location?: { country?: string; country_code?: string; state?: string; city?: string; zip?: string; timezone?: string; latitude?: number; longitude?: number };
  city?: string; region?: string; country?: string; lat?: number; lon?: number;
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
  // A flag the API did not send is left out: "no" would claim something nobody checked.
  const flag = (v?: boolean) => (v === undefined ? undefined : v ? yes : no);
  const asn = typeof d.asn === 'string' ? d.asn : d.asn?.asn !== undefined ? `AS${d.asn.asn}` : undefined;
  const company = typeof d.company === 'string' ? d.company : d.company?.name;
  const country = d.location?.country ? `${d.location.country} (${d.location.country_code})` : d.country;
  const lat = d.location?.latitude ?? d.lat;
  const lon = d.location?.longitude ?? d.lon;
  const rows: [string, string | undefined][] = [
    ['IP', d.ip],
    ['Hostname', d.hostname],
    ['RIR', d.rir],
    ['ASN', asn],
    ['Organization', typeof d.asn === 'object' ? d.asn.org : undefined],
    ['Route', typeof d.asn === 'object' ? d.asn.route : undefined],
    ['Network type', typeof d.asn === 'object' ? d.asn.type : undefined],
    ['Company', company],
    ['Company type', typeof d.company === 'object' ? d.company.type : undefined],
    ['Country', country],
    ['Region', d.location?.state ?? d.region],
    ['City', d.location?.city ?? d.city],
    ['Timezone', d.location?.timezone ?? d.timezone],
    ['Coordinates', lat !== undefined && lon !== undefined ? `${lat}, ${lon}` : undefined],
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
