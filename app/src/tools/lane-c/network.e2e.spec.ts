import { expect, test, type Page } from '@playwright/test';

const DOMAIN = 'example.com';
const DNS_REQUEST = /^https:\/\/[^/]+\/(?:resolve|dns-query)\?/;
const PROVIDER_HOSTS = ['cloudflare-dns.com', 'dns.alidns.com', 'dns.google', 'doh.dns.sb'];

type RecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'NS' | 'TXT' | 'SOA' | 'CAA';
type ResolverRecordType = Exclude<RecordType, 'SOA' | 'CAA'>;

interface DnsResponse {
  Status: number;
  TC: boolean;
  RD: boolean;
  RA: boolean;
  AD: boolean;
  CD: boolean;
  Question: { name: string; type: number }[];
  Answer: { name: string; type: number; TTL: number; data: string }[];
}

const PROPAGATION_TYPES: RecordType[] = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA', 'CAA'];
const RESOLVER_TYPES: ResolverRecordType[] = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT'];

const RESPONSE_FIXTURES: Record<RecordType, DnsResponse> = {
  A: {
    Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false,
    Question: [{ name: 'example.com.', type: 1 }],
    Answer: [{ name: 'example.com.', type: 1, TTL: 300, data: '203.0.113.42' }],
  },
  AAAA: {
    Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false,
    Question: [{ name: 'example.com.', type: 28 }],
    Answer: [{ name: 'example.com.', type: 28, TTL: 300, data: '2001:db8::42' }],
  },
  CNAME: {
    Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false,
    Question: [{ name: 'example.com.', type: 5 }],
    Answer: [{ name: 'example.com.', type: 5, TTL: 300, data: 'alias.example.com.' }],
  },
  MX: {
    Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false,
    Question: [{ name: 'example.com.', type: 15 }],
    Answer: [{ name: 'example.com.', type: 15, TTL: 300, data: '10 mail.example.com.' }],
  },
  NS: {
    Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false,
    Question: [{ name: 'example.com.', type: 2 }],
    Answer: [{ name: 'example.com.', type: 2, TTL: 300, data: 'ns1.example.com.' }],
  },
  TXT: {
    Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false,
    Question: [{ name: 'example.com.', type: 16 }],
    Answer: [{ name: 'example.com.', type: 16, TTL: 300, data: '"v=spf1 include:example.com -all"' }],
  },
  SOA: {
    Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false,
    Question: [{ name: 'example.com.', type: 6 }],
    Answer: [{ name: 'example.com.', type: 6, TTL: 300, data: 'ns1.example.com. hostmaster.example.com. 2026122401 3600 600 604800 300' }],
  },
  CAA: {
    Status: 0, TC: false, RD: true, RA: true, AD: false, CD: false,
    Question: [{ name: 'example.com.', type: 257 }],
    Answer: [{ name: 'example.com.', type: 257, TTL: 300, data: '0 issue "letsencrypt.org"' }],
  },
};

const PROPAGATION_OUTPUTS: Record<RecordType, string> = {
  A: 'example.com  A\n\nGoogle (US): NOERROR, 0 ms\n  A 203.0.113.42 (TTL 300)\nCloudflare (US): NOERROR, 0 ms\n  A 203.0.113.42 (TTL 300)\nDNS.SB (EU): NOERROR, 0 ms\n  A 203.0.113.42 (TTL 300)\nAliDNS (CN): NOERROR, 0 ms\n  A 203.0.113.42 (TTL 300)\n\nAll 4 resolvers give the same answer.',
  AAAA: 'example.com  AAAA\n\nGoogle (US): NOERROR, 0 ms\n  AAAA 2001:db8::42 (TTL 300)\nCloudflare (US): NOERROR, 0 ms\n  AAAA 2001:db8::42 (TTL 300)\nDNS.SB (EU): NOERROR, 0 ms\n  AAAA 2001:db8::42 (TTL 300)\nAliDNS (CN): NOERROR, 0 ms\n  AAAA 2001:db8::42 (TTL 300)\n\nAll 4 resolvers give the same answer.',
  CNAME: 'example.com  CNAME\n\nGoogle (US): NOERROR, 0 ms\n  CNAME alias.example.com. (TTL 300)\nCloudflare (US): NOERROR, 0 ms\n  CNAME alias.example.com. (TTL 300)\nDNS.SB (EU): NOERROR, 0 ms\n  CNAME alias.example.com. (TTL 300)\nAliDNS (CN): NOERROR, 0 ms\n  CNAME alias.example.com. (TTL 300)\n\nAll 4 resolvers give the same answer.',
  MX: 'example.com  MX\n\nGoogle (US): NOERROR, 0 ms\n  MX 10 mail.example.com. (TTL 300)\nCloudflare (US): NOERROR, 0 ms\n  MX 10 mail.example.com. (TTL 300)\nDNS.SB (EU): NOERROR, 0 ms\n  MX 10 mail.example.com. (TTL 300)\nAliDNS (CN): NOERROR, 0 ms\n  MX 10 mail.example.com. (TTL 300)\n\nAll 4 resolvers give the same answer.',
  NS: 'example.com  NS\n\nGoogle (US): NOERROR, 0 ms\n  NS ns1.example.com. (TTL 300)\nCloudflare (US): NOERROR, 0 ms\n  NS ns1.example.com. (TTL 300)\nDNS.SB (EU): NOERROR, 0 ms\n  NS ns1.example.com. (TTL 300)\nAliDNS (CN): NOERROR, 0 ms\n  NS ns1.example.com. (TTL 300)\n\nAll 4 resolvers give the same answer.',
  TXT: 'example.com  TXT\n\nGoogle (US): NOERROR, 0 ms\n  TXT v=spf1 include:example.com -all (TTL 300)\nCloudflare (US): NOERROR, 0 ms\n  TXT v=spf1 include:example.com -all (TTL 300)\nDNS.SB (EU): NOERROR, 0 ms\n  TXT v=spf1 include:example.com -all (TTL 300)\nAliDNS (CN): NOERROR, 0 ms\n  TXT v=spf1 include:example.com -all (TTL 300)\n\nAll 4 resolvers give the same answer.',
  SOA: 'example.com  SOA\n\nGoogle (US): NOERROR, 0 ms\n  SOA ns1.example.com. hostmaster.example.com. 2026122401 3600 600 604800 300 (TTL 300)\nCloudflare (US): NOERROR, 0 ms\n  SOA ns1.example.com. hostmaster.example.com. 2026122401 3600 600 604800 300 (TTL 300)\nDNS.SB (EU): NOERROR, 0 ms\n  SOA ns1.example.com. hostmaster.example.com. 2026122401 3600 600 604800 300 (TTL 300)\nAliDNS (CN): NOERROR, 0 ms\n  SOA ns1.example.com. hostmaster.example.com. 2026122401 3600 600 604800 300 (TTL 300)\n\nAll 4 resolvers give the same answer.',
  CAA: 'example.com  CAA\n\nGoogle (US): NOERROR, 0 ms\n  CAA 0 issue "letsencrypt.org" (TTL 300)\nCloudflare (US): NOERROR, 0 ms\n  CAA 0 issue "letsencrypt.org" (TTL 300)\nDNS.SB (EU): NOERROR, 0 ms\n  CAA 0 issue "letsencrypt.org" (TTL 300)\nAliDNS (CN): NOERROR, 0 ms\n  CAA 0 issue "letsencrypt.org" (TTL 300)\n\nAll 4 resolvers give the same answer.',
};

const RESOLVER_OUTPUTS: Record<ResolverRecordType, string> = {
  A: 'example.com  A\n\n[CN] AliDNS: NOERROR (0 ms)\n    A 203.0.113.42 (TTL 300)\n[EU] DNS.SB: NOERROR (0 ms)\n    A 203.0.113.42 (TTL 300)\n[US] Cloudflare: NOERROR (0 ms)\n    A 203.0.113.42 (TTL 300)\n[US] Google: NOERROR (0 ms)\n    A 203.0.113.42 (TTL 300)',
  AAAA: 'example.com  AAAA\n\n[CN] AliDNS: NOERROR (0 ms)\n    AAAA 2001:db8::42 (TTL 300)\n[EU] DNS.SB: NOERROR (0 ms)\n    AAAA 2001:db8::42 (TTL 300)\n[US] Cloudflare: NOERROR (0 ms)\n    AAAA 2001:db8::42 (TTL 300)\n[US] Google: NOERROR (0 ms)\n    AAAA 2001:db8::42 (TTL 300)',
  CNAME: 'example.com  CNAME\n\n[CN] AliDNS: NOERROR (0 ms)\n    CNAME alias.example.com. (TTL 300)\n[EU] DNS.SB: NOERROR (0 ms)\n    CNAME alias.example.com. (TTL 300)\n[US] Cloudflare: NOERROR (0 ms)\n    CNAME alias.example.com. (TTL 300)\n[US] Google: NOERROR (0 ms)\n    CNAME alias.example.com. (TTL 300)',
  MX: 'example.com  MX\n\n[CN] AliDNS: NOERROR (0 ms)\n    MX 10 mail.example.com. (TTL 300)\n[EU] DNS.SB: NOERROR (0 ms)\n    MX 10 mail.example.com. (TTL 300)\n[US] Cloudflare: NOERROR (0 ms)\n    MX 10 mail.example.com. (TTL 300)\n[US] Google: NOERROR (0 ms)\n    MX 10 mail.example.com. (TTL 300)',
  NS: 'example.com  NS\n\n[CN] AliDNS: NOERROR (0 ms)\n    NS ns1.example.com. (TTL 300)\n[EU] DNS.SB: NOERROR (0 ms)\n    NS ns1.example.com. (TTL 300)\n[US] Cloudflare: NOERROR (0 ms)\n    NS ns1.example.com. (TTL 300)\n[US] Google: NOERROR (0 ms)\n    NS ns1.example.com. (TTL 300)',
  TXT: 'example.com  TXT\n\n[CN] AliDNS: NOERROR (0 ms)\n    TXT v=spf1 include:example.com -all (TTL 300)\n[EU] DNS.SB: NOERROR (0 ms)\n    TXT v=spf1 include:example.com -all (TTL 300)\n[US] Cloudflare: NOERROR (0 ms)\n    TXT v=spf1 include:example.com -all (TTL 300)\n[US] Google: NOERROR (0 ms)\n    TXT v=spf1 include:example.com -all (TTL 300)',
};

async function installDnsRoutes(page: Page, recordType: RecordType, fixture: DnsResponse): Promise<string[]> {
  const requestedHosts: string[] = [];
  await page.route(DNS_REQUEST, async (route) => {
    const url = new URL(route.request().url());
    expect(PROVIDER_HOSTS).toContain(url.hostname);
    expect(url.searchParams.get('name')).toBe(DOMAIN);
    expect(url.searchParams.get('type')).toBe(recordType);
    requestedHosts.push(url.hostname);
    await route.fulfill({
      status: 200,
      contentType: 'application/dns-json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(fixture),
    });
  });
  return requestedHosts;
}

async function assertDnsOutput(
  page: Page,
  route: string,
  recordTypes: readonly string[],
  recordType: RecordType,
  action: string,
  outputLabel: string,
  fixture: DnsResponse,
  expectedOutput: string,
) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  const requestedHosts = await installDnsRoutes(page, recordType, fixture);

  await page.goto(route);
  await page.getByRole('textbox', { name: 'Domain', exact: true }).fill(DOMAIN);

  const select = page.getByRole('combobox', { name: 'Record type', exact: true });
  await select.click();
  await expect(page.getByRole('option')).toHaveText([...recordTypes]);
  await page.getByRole('option', { name: recordType, exact: true }).click();
  await expect(page.getByRole('option')).toHaveCount(0);

  const pauseTime = await page.evaluate(() => Date.now() + 1000);
  await page.clock.pauseAt(new Date(pauseTime));
  await page.getByRole('button', { name: action, exact: true }).click();

  const output = page.getByRole('textbox', { name: outputLabel, exact: true });
  await expect(output).toBeVisible();
  await expect(output).toHaveValue(expectedOutput);
  expect(requestedHosts.sort()).toEqual(PROVIDER_HOSTS);
}

test.describe('DNS propagation tester', () => {
  for (const recordType of PROPAGATION_TYPES) {
    test(`${recordType} shows the exact response from every resolver`, async ({ page }) => {
      await assertDnsOutput(
        page,
        '/dns-propagation-tester',
        PROPAGATION_TYPES,
        recordType,
        'Check propagation',
        'Result',
        RESPONSE_FIXTURES[recordType],
        PROPAGATION_OUTPUTS[recordType],
      );
    });
  }
});

test.describe('DNS resolver', () => {
  for (const recordType of RESOLVER_TYPES) {
    test(`${recordType} shows the exact response from every resolver`, async ({ page }) => {
      await assertDnsOutput(
        page,
        '/dns-resolver',
        RESOLVER_TYPES,
        recordType,
        'Ask the resolvers',
        'Answers',
        RESPONSE_FIXTURES[recordType],
        RESOLVER_OUTPUTS[recordType],
      );
    });
  }
});

test.describe('DNS invalid domain input', () => {
  for (const { route, action, outputLabel } of [
    { route: '/dns-propagation-tester', action: 'Check propagation', outputLabel: 'Result' },
    { route: '/dns-resolver', action: 'Ask the resolvers', outputLabel: 'Answers' },
  ]) {
    test(`${route} explains an invalid domain without sending a request`, async ({ page }) => {
      let requestCount = 0;
      await page.route(DNS_REQUEST, async (request) => {
        requestCount += 1;
        await request.abort();
      });

      await page.goto(route);
      await page.getByRole('textbox', { name: 'Domain', exact: true }).fill('not a domain');
      await page.getByRole('button', { name: action, exact: true }).click();

      const error = page.locator('.vk-why span');
      await expect(error.nth(0)).toHaveText('What happened: What you typed is not something this tool can use.');
      await expect(error.nth(1)).toHaveText('What to do: Type a domain name such as example.com.');
      await expect(page.getByRole('textbox', { name: outputLabel, exact: true })).toHaveCount(0);
      expect(requestCount).toBe(0);
    });
  }
});
