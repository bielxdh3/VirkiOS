import { DOH_PROVIDERS, RECORD_TYPES, formatAnswer, queryDoh, type DohReply } from '../_net-utils/doh';
import { NetError, isDomain, isIPv4, isIPv6, normalizeHost, type FetchLike } from '../_net-utils/net';

export { testDns, formatDnsTest, reverseName };

/** `8.8.4.4` becomes `4.4.8.8.in-addr.arpa`; an IPv6 address becomes its `ip6.arpa` name. */
function reverseName(ip: string): string | null {
  if (isIPv4(ip)) {
    return `${ip.split('.').reverse().join('.')}.in-addr.arpa`;
  }
  if (isIPv6(ip)) {
    const [head, tail = ''] = ip.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const groups = ip.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
    const hex = groups.map((g) => g.padStart(4, '0')).join('');
    return `${[...hex].reverse().join('.')}.ip6.arpa`;
  }
  return null;
}

/** One question to the chosen resolver (Cloudflare, Google...). A PTR question takes an IP address. */
async function testDns(input: string, type: string, providerId: string, opts: { fetchFn?: FetchLike; signal?: AbortSignal } = {}): Promise<DohReply & { name: string; type: string }> {
  const provider = DOH_PROVIDERS.find((p) => p.id === providerId) ?? DOH_PROVIDERS[0];
  if (!(RECORD_TYPES as readonly string[]).includes(type)) {
    throw new NetError('invalid-input', `Unknown record type: ${type}`);
  }
  const host = normalizeHost(input);
  const name = type === 'PTR' && host && (isIPv4(host) || isIPv6(host)) ? reverseName(host) : host;
  if (!name || (type !== 'PTR' && !isDomain(name)) || (type === 'PTR' && !name.endsWith('.arpa'))) {
    throw new NetError('invalid-input', `Not a valid name for ${type}: ${input}`);
  }
  const reply = await queryDoh(provider, name, type, opts);
  return { ...reply, name, type };
}

function formatDnsTest(result: Awaited<ReturnType<typeof testDns>>, label: (key: 'signed' | 'unsigned' | 'empty') => string): string {
  const lines = [
    `${result.name}  ${result.type}`,
    `${result.provider.name}: ${result.rcode}, ${result.ms} ms, DNSSEC: ${result.authenticated ? label('signed') : label('unsigned')}`,
    '',
  ];
  if (result.answers.length === 0) {
    lines.push(label('empty'));
  }
  for (const answer of result.answers) {
    lines.push(formatAnswer(answer));
  }
  return lines.join('\n');
}
