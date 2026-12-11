import { NetError, fetchTimeout, isDomain, isIP, normalizeHost, type FetchLike } from '../_net-utils/net';

export { lookupRdap, formatRdap, queryKind };

type Kind = 'domain' | 'ip' | 'asn';

/** What the person typed: a domain, an IP or an AS number (`AS15169` or `15169`). */
function queryKind(input: string): { kind: Kind; value: string } | null {
  const text = input.trim();
  const asn = /^(?:AS)?(\d{1,10})$/i.exec(text);
  if (asn) {
    return { kind: 'asn', value: asn[1] };
  }
  const host = normalizeHost(text);
  if (!host) {
    return null;
  }
  if (isIP(host)) {
    return { kind: 'ip', value: host };
  }
  return isDomain(host) ? { kind: 'domain', value: host } : null;
}

interface Rdap {
  [key: string]: unknown;
}

/** RDAP (the modern WHOIS) through rdap.org, which sends the question to the right registry. */
async function lookupRdap(input: string, opts: { fetchFn?: FetchLike; signal?: AbortSignal } = {}): Promise<{ kind: Kind; value: string; data: Rdap }> {
  const q = queryKind(input);
  if (!q) {
    throw new NetError('invalid-input', `Not a domain, IP or AS number: ${input}`);
  }
  const path = q.kind === 'asn' ? `autnum/${q.value}` : `${q.kind}/${encodeURIComponent(q.value)}`;
  const response = await fetchTimeout(`https://rdap.org/${path}`, { headers: { Accept: 'application/rdap+json, application/json' }, timeoutMs: 12000, ...opts });
  if (response.status === 404) {
    throw new NetError('no-result', `No registration found for ${q.value}`);
  }
  if (!response.ok) {
    throw new NetError('upstream-error', `RDAP answered HTTP ${response.status}`);
  }
  try {
    return { ...q, data: (await response.json()) as Rdap };
  }
  catch {
    throw new NetError('upstream-error', 'RDAP did not answer in JSON');
  }
}

interface Entity {
  roles?: string[];
  handle?: string;
  vcardArray?: [string, [string, unknown, string, unknown][]];
  entities?: Entity[];
}

function vcardName(entity: Entity): string | null {
  const fn = entity.vcardArray?.[1]?.find((f) => f[0] === 'fn');
  return typeof fn?.[3] === 'string' ? fn[3] : null;
}

function entityLines(entities: Entity[] | undefined, depth = 0): string[] {
  const lines: string[] = [];
  for (const e of entities ?? []) {
    const name = vcardName(e) ?? e.handle;
    if (name && e.roles?.length) {
      lines.push(`${e.roles.join(', ')}: ${name}`);
    }
    if (depth < 1) {
      lines.push(...entityLines(e.entities, depth + 1));
    }
  }
  return lines;
}

/** The main facts as `Label: value` lines (the labels stay as RDAP names them, so they can be searched). */
function formatRdap(result: Awaited<ReturnType<typeof lookupRdap>>): string {
  const d = result.data as Rdap & {
    ldhName?: string; name?: string; handle?: string; status?: string[]; country?: string; type?: string;
    startAddress?: string; endAddress?: string; startAutnum?: number; endAutnum?: number;
    events?: { eventAction: string; eventDate: string }[]; nameservers?: { ldhName: string }[]; secureDNS?: { delegationSigned?: boolean };
    entities?: Entity[]; port43?: string;
  };
  const lines: string[] = [];
  const add = (label: string, value: unknown) => value !== undefined && value !== null && value !== '' && lines.push(`${label}: ${value}`);
  if (result.kind === 'domain') {
    add('Domain', d.ldhName ?? result.value);
  }
  else {
    add('Name', d.name);
  }
  add('Handle', d.handle);
  add('Status', d.status?.join(', '));
  if (result.kind === 'ip') {
    add('Range', d.startAddress && `${d.startAddress} - ${d.endAddress}`);
    add('Type', d.type);
  }
  if (result.kind === 'asn') {
    add('AS range', d.startAutnum !== undefined && `AS${d.startAutnum}${d.endAutnum !== d.startAutnum ? ` - AS${d.endAutnum}` : ''}`);
  }
  add('Country', d.country);
  for (const e of d.events ?? []) {
    add(`Event ${e.eventAction}`, e.eventDate);
  }
  add('Nameservers', d.nameservers?.map((n) => n.ldhName.toLowerCase()).join(', '));
  if (d.secureDNS) {
    add('DNSSEC', d.secureDNS.delegationSigned ? 'signed' : 'unsigned');
  }
  lines.push(...entityLines(d.entities));
  add('Whois server', d.port43);
  return lines.join('\n');
}
