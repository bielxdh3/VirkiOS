import { expect, test, type Page } from '@playwright/test';

const DOMAIN = 'example.com';
const DNS_REQUEST = /^https:\/\/[^/]+\/(?:resolve|dns-query)\?/;
const PROVIDER_HOSTS = ['cloudflare-dns.com', 'dns.alidns.com', 'dns.google', 'doh.dns.sb'];
const CONNECTIVITY_URL = 'https://api.example.test/no-cors';

interface FetchDiagnostic {
  phase: 'started' | 'fulfilled' | 'rejected';
  url: string;
  detail?: string;
}

type DiagnosticWindow = Window & {
  __laneCFetchDiagnostics?: FetchDiagnostic[];
  __laneCFrozenPerformanceNow?: boolean;
  __laneCRestorePerformanceNow?: () => void;
};

interface FetchDiagnosticSnapshot {
  fetch: FetchDiagnostic[];
  requestFailures: string[];
  consoleErrors: string[];
}

async function installFetchDiagnostics(page: Page, targetUrl: string): Promise<() => Promise<FetchDiagnosticSnapshot>> {
  const requestFailures: string[] = [];
  const consoleErrors: string[] = [];
  page.on('requestfailed', (request) => {
    if (request.url() === targetUrl) {
      requestFailures.push(
        `${request.method()} ${request.url()}: ${request.failure()?.errorText ?? 'unknown failure'}`,
      );
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes(targetUrl)) {
      consoleErrors.push(message.text());
    }
  });

  await page.addInitScript((target) => {
    const diagnosticWindow = window as DiagnosticWindow;
    const events: FetchDiagnostic[] = diagnosticWindow.__laneCFetchDiagnostics = [];
    const nativePerformanceNow = performance.now.bind(performance);
    diagnosticWindow.__laneCRestorePerformanceNow = () => {
      Object.defineProperty(performance, 'now', { configurable: true, value: nativePerformanceNow });
    };
    const nativeFetch = window.fetch.bind(window);
    window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
      if (url !== target) {
        return nativeFetch(input, init);
      }

      const mode = init?.mode ?? (input instanceof Request ? input.mode : 'default');
      const restorePerformanceNow = diagnosticWindow.__laneCFrozenPerformanceNow
        ? diagnosticWindow.__laneCRestorePerformanceNow
        : undefined;
      diagnosticWindow.__laneCFrozenPerformanceNow = false;
      events.push({ phase: 'started', url, detail: `mode=${mode}; method=${init?.method ?? 'GET'}` });
      let result: Promise<Response>;
      try {
        result = nativeFetch(input, init);
      }
      catch (error) {
        events.push({
          phase: 'rejected',
          url,
          detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
        });
        if (restorePerformanceNow) {
          queueMicrotask(restorePerformanceNow);
        }
        throw error;
      }
      void result.then(
        (response) => {
          events.push({ phase: 'fulfilled', url, detail: `${response.type}; status=${response.status}` });
          if (restorePerformanceNow) {
            queueMicrotask(restorePerformanceNow);
          }
        },
        (error: unknown) => {
          events.push({
            phase: 'rejected',
            url,
            detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
          });
          if (restorePerformanceNow) {
            queueMicrotask(restorePerformanceNow);
          }
        },
      );
      return result;
    }) as typeof window.fetch;
  }, targetUrl);

  return async () => ({
    fetch: await page.evaluate(() =>
      ((window as DiagnosticWindow).__laneCFetchDiagnostics ?? []).map((event) => ({ ...event })),
    ),
    requestFailures: [...requestFailures],
    consoleErrors: [...consoleErrors],
  });
}

async function freezeConnectivityDurationForNextRun(page: Page): Promise<void> {
  await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>('[data-test="run"]');
    if (!button) {
      throw new Error('Connectivity run button is missing.');
    }
    const diagnosticWindow = window as DiagnosticWindow;
    button.addEventListener('click', () => {
      diagnosticWindow.__laneCFrozenPerformanceNow = true;
      Object.defineProperty(performance, 'now', { configurable: true, value: () => 0 });
    }, { capture: true, once: true });
  });
}

async function expectConnectivityOutput(
  page: Page,
  expected: string,
  getDiagnostics: () => Promise<FetchDiagnosticSnapshot>,
): Promise<void> {
  const output = page.getByRole('textbox', { name: 'Result', exact: true });
  try {
    await expect(output).toHaveValue(expected);
  }
  catch (error) {
    const diagnostics = await getDiagnostics();
    throw new Error([
      error instanceof Error ? error.message : String(error),
      `Browser fetch diagnostics: ${JSON.stringify(diagnostics)}`,
    ].join('\n'));
  }
}

async function expectConnectivityRequests(
  observed: string[],
  intercepted: string[],
  getDiagnostics: () => Promise<FetchDiagnosticSnapshot>,
  expected: { observed: string[]; intercepted: string[]; fetch: string[] },
): Promise<void> {
  const actual = async () => {
    const diagnostics = await getDiagnostics();
    return {
      observed: [...observed],
      intercepted: [...intercepted],
      fetch: diagnostics.fetch.map(({ phase, url }) => `${phase} ${url}`),
    };
  };
  try {
    await expect.poll(actual).toEqual(expected);
  }
  catch (error) {
    throw new Error([
      error instanceof Error ? error.message : String(error),
      `Browser network diagnostics: ${JSON.stringify(await getDiagnostics())}`,
    ].join('\n'));
  }
}

function observeConnectivityRequests(page: Page, appOrigin: string, isObserving: () => boolean) {
  const observed: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (isObserving() && url.origin !== appOrigin) {
      observed.push(`${request.method()} ${url.href}`);
    }
  });
  return observed;
}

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

test('asn-history: normalizes an IPv4 address and lists the exact origin history', async ({ page }) => {
  const requested: URL[] = [];
  await page.route('https://stat.ripe.net/data/**', async (route) => {
    const url = new URL(route.request().url());
    requested.push(url);
    const body = url.pathname.endsWith('/routing-history/data.json')
      ? {
          data: {
            by_origin: [
              {
                origin: 111,
                prefixes: [{ prefix: '8.8.8.0/24', timelines: [{ starttime: '2010-01-01T00:00:00', endtime: '2015-01-01T00:00:00', full_peers_seeing: 80 }] }],
              },
              {
                origin: 15169,
                prefixes: [{ prefix: '8.8.8.0/24', timelines: [{ starttime: '2020-01-01T00:00:00', endtime: '2026-12-01T00:00:00', full_peers_seeing: 300 }] }],
              },
            ],
          },
        }
      : url.pathname.endsWith('/as-overview/data.json') && url.searchParams.get('resource') === 'AS15169'
        ? { data: { holder: 'GOOGLE - Google LLC' } }
        : { data: {} };

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  });

  await page.goto('/asn-history');
  await page.getByRole('textbox', { name: 'IP address or range', exact: true }).fill('8.8.8.8');
  await page.getByRole('button', { name: 'Show history', exact: true }).click();

  await expect(page.getByRole('textbox', { name: 'History', exact: true })).toHaveValue(
    '8.8.8.0/24\n\nAS15169 Google LLC\n  2020-01-01 -> 2026-12-01, 300 peers\n  8.8.8.0/24\nAS111\n  2010-01-01 -> 2015-01-01, 80 peers\n  8.8.8.0/24',
  );
  const routingRequest = requested.find((url) => url.pathname.endsWith('/routing-history/data.json'));
  expect(routingRequest?.searchParams.get('resource')).toBe('8.8.8.0/24');
  expect(routingRequest?.searchParams.get('min_peers_seeing')).toBe('30');
  expect(
    requested
      .filter((url) => url.pathname.endsWith('/as-overview/data.json'))
      .map((url) => url.searchParams.get('resource'))
      .sort((left, right) => (left ?? '').localeCompare(right ?? '')),
  ).toEqual(['AS111', 'AS15169']);
});

test('asn-history: explains invalid input without sending a request', async ({ page }) => {
  let requestCount = 0;
  await page.route('https://stat.ripe.net/data/**', async (route) => {
    requestCount += 1;
    await route.abort();
  });

  await page.goto('/asn-history');
  await page.getByRole('textbox', { name: 'IP address or range', exact: true }).fill('not an address');
  await page.getByRole('button', { name: 'Show history', exact: true }).click();

  const error = page.locator('.vk-why span');
  await expect(error.nth(0)).toHaveText('What happened: What you typed is not something this tool can use.');
  await expect(error.nth(1)).toHaveText('What to do: Type an IP address (8.8.8.8) or a range (8.8.8.0/24).');
  await expect(page.getByRole('textbox', { name: 'History', exact: true })).toHaveCount(0);
  expect(requestCount).toBe(0);
});

test.describe('connectivity-test', () => {
  test.use({ serviceWorkers: 'block' });

  test('every round option reports the exact fixed response', async ({ page }) => {
    const appOrigin = new URL(String(test.info().project.use.baseURL)).origin;
    let observing = false;
    const observed = observeConnectivityRequests(page, appOrigin, () => observing);
    const fetchDiagnostics = await installFetchDiagnostics(page, CONNECTIVITY_URL);
    const requested: string[] = [];
    await page.route(CONNECTIVITY_URL, async (route) => {
      if (!observing) {
        await route.continue();
        return;
      }
      expect(route.request().method()).toBe('GET');
      requested.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'text/plain',
        headers: {
          'access-control-allow-origin': '*',
          'cross-origin-resource-policy': 'cross-origin',
        },
        body: 'fixed reachability response',
      });
    });
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });

    const response = await page.goto('/connectivity-test');
    expect(response).not.toBeNull();
    const responseHeaders = response?.headers() ?? {};
    expect(responseHeaders).not.toHaveProperty('cross-origin-embedder-policy');
    expect(responseHeaders).not.toHaveProperty('cross-origin-opener-policy');
    await expect.poll(() => page.evaluate(() => crossOriginIsolated)).toBe(false);
    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length))
      .toBe(0);
    const sites = page.getByRole('textbox', { name: 'Sites, one per line (empty for the default list)', exact: true });
    await sites.fill(CONNECTIVITY_URL);
    await expect(sites).toHaveValue(CONNECTIVITY_URL);
    const rounds = page.getByRole('combobox', { name: 'Rounds', exact: true });
    for (const [value, totalRequests] of [['1', 1], ['3', 4], ['5', 9]] as const) {
      await rounds.click();
      await page.getByRole('option', { name: value, exact: true }).click();
      await expect(rounds).toHaveText(value);
      observing = true;
      await freezeConnectivityDurationForNextRun(page);
      await page.getByRole('button', { name: 'Test access', exact: true }).click();
      await expectConnectivityOutput(
        page,
        'api.example.test: reachable, 0 ms\n\n1 of 1 sites reachable.',
        fetchDiagnostics,
      );
      const expectedRequests = Array.from({ length: totalRequests }, () => `GET ${CONNECTIVITY_URL}`);
      await expectConnectivityRequests(observed, requested, fetchDiagnostics, {
        observed: expectedRequests,
        intercepted: Array(totalRequests).fill(CONNECTIVITY_URL),
        fetch: Array.from({ length: totalRequests }, () => [
          `started ${CONNECTIVITY_URL}`,
          `fulfilled ${CONNECTIVITY_URL}`,
        ]).flat(),
      });
    }
  });

  test('explains an unreachable site in the exact result', async ({ page }) => {
    const appOrigin = new URL(String(test.info().project.use.baseURL)).origin;
    let observing = false;
    const observed = observeConnectivityRequests(page, appOrigin, () => observing);
    const fetchDiagnostics = await installFetchDiagnostics(page, CONNECTIVITY_URL);
    const requested: string[] = [];
    await page.route(CONNECTIVITY_URL, async (route) => {
      if (!observing) {
        await route.continue();
        return;
      }
      requested.push(route.request().url());
      await route.abort();
    });
    const response = await page.goto('/connectivity-test');
    expect(response).not.toBeNull();
    const responseHeaders = response?.headers() ?? {};
    expect(responseHeaders).not.toHaveProperty('cross-origin-embedder-policy');
    expect(responseHeaders).not.toHaveProperty('cross-origin-opener-policy');
    await expect.poll(() => page.evaluate(() => crossOriginIsolated)).toBe(false);
    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length))
      .toBe(0);
    const sites = page.getByRole('textbox', { name: 'Sites, one per line (empty for the default list)', exact: true });
    await sites.fill(CONNECTIVITY_URL);
    await expect(sites).toHaveValue(CONNECTIVITY_URL);
    observing = true;
    await page.getByRole('button', { name: 'Test access', exact: true }).click();

    await expectConnectivityOutput(
      page,
      'api.example.test: no answer\n\n0 of 1 sites reachable.',
      fetchDiagnostics,
    );
    await expectConnectivityRequests(observed, requested, fetchDiagnostics, {
      observed: [`GET ${CONNECTIVITY_URL}`],
      intercepted: [CONNECTIVITY_URL],
      fetch: [`started ${CONNECTIVITY_URL}`, `rejected ${CONNECTIVITY_URL}`],
    });
  });
});
