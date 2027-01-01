import { readFileSync } from 'node:fs';
import { type Page, type Route, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8')).tools as Record<string, any>;

const CORS = {
  'access-control-allow-origin': '*',
  'cross-origin-resource-policy': 'cross-origin',
};

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: CORS,
    body: JSON.stringify(body),
  });
}

async function fulfillText(route: Route, body: string, status = 200, contentType = 'text/plain') {
  await route.fulfill({ status, contentType, headers: CORS, body });
}

// Labels come from the English locale the screen shows, so each case only names option keys.
async function setOption(page: Page, tool: string, key: string, value: string | number | boolean) {
  const option = en[tool].options[key];
  const label = new RegExp(`^\\s*${option.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`);
  const field = page.locator('.vk-field').filter({ has: page.locator('.vk-field-label, .vk-sr', { hasText: label }) });
  if (typeof value === 'boolean') {
    const toggle = field.getByRole('switch');
    if ((await toggle.getAttribute('aria-checked')) !== String(value)) {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute('aria-checked', String(value));
  }
  else if (option.values && await field.getByRole('radiogroup').count()) {
    await field.getByRole('radio', { name: option.values[value as string], exact: true }).click();
  }
  else if (option.values) {
    const combobox = field.getByRole('combobox');
    await combobox.click();
    await expect(combobox).toHaveAttribute('aria-expanded', 'true');
    const listId = await combobox.getAttribute('aria-controls');
    expect(listId).toBeTruthy();
    const list = page.locator(`[id="${listId}"]`);
    await expect(list).toBeVisible();
    const optionLabel = option.values[value as string];
    const optionIds = await list.locator('[role=option]').evaluateAll((elements) =>
      elements.map((element) => element.id),
    );
    const targetIndex = await list.locator('[role=option]').evaluateAll(
      (elements, wanted) => elements.findIndex((element) => element.textContent?.trim() === wanted),
      optionLabel,
    );
    expect(targetIndex).toBeGreaterThanOrEqual(0);
    await expect(combobox).toHaveAttribute('aria-activedescendant', /-opt-\d+$/);
    const activeId = await combobox.getAttribute('aria-activedescendant');
    const currentIndex = optionIds.indexOf(activeId as string);
    expect(currentIndex).toBeGreaterThanOrEqual(0);
    const steps = (targetIndex - currentIndex + optionIds.length) % optionIds.length;
    for (let step = 0; step < steps; step += 1) {
      await page.keyboard.press('ArrowDown');
    }
    if (steps > 0) {
      await expect(combobox).toHaveAttribute('aria-activedescendant', optionIds[targetIndex]);
    }
    await page.keyboard.press('Enter');
    await expect(combobox).toHaveAttribute('aria-expanded', 'false');
    await expect(combobox).toContainText(optionLabel);
  }
  else {
    const input = field.locator('input, textarea').first();
    await input.fill(String(value));
    await input.blur();
  }
}

const inputArea = (page: Page) => page.locator('[data-test=input] textarea').first();
const outputArea = (page: Page) => page.locator('[data-test=output] textarea').first();
const runButton = (page: Page) => page.locator('[data-test=run]');

async function expectNetError(page: Page, tool: string, code: string) {
  const error = page.locator('.vk-why span');
  await expect(error.nth(0)).toHaveText(`What happened: ${en[tool].errors[code].what}`);
  await expect(error.nth(1)).toHaveText(`What to do: ${en[tool].errors[code].todo}`);
  await expect(page.locator('[data-test=output]')).toHaveCount(0);
}

function pinPerformanceNow(page: Page) {
  return page.addInitScript(() => {
    Object.defineProperty(performance, 'now', { configurable: true, value: () => 0 });
  });
}

test.describe('dns-tester', () => {
  test('every resolver shows the exact reply and DNSSEC flag', async ({ page }) => {
    await pinPerformanceNow(page);
    const requests: { host: string; url: string; accept: string | undefined }[] = [];
    await page.route(/^https:\/\/(?:cloudflare-dns\.com|dns\.google|doh\.dns\.sb|dns\.alidns\.com)\//, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      requests.push({ host: url.hostname, url: request.url(), accept: request.headers().accept });
      await fulfillJson(route, {
        Status: 0,
        AD: url.hostname === 'dns.google',
        Answer: [{ name: 'example.com.', type: 1, TTL: 300, data: '203.0.113.42' }],
      });
    });

    await page.goto('/dns-tester');
    await inputArea(page).fill('example.com');
    const providers = [
      ['cloudflare', 'Cloudflare', 'cloudflare-dns.com', 'https://cloudflare-dns.com/dns-query?ct=application/dns-json&name=example.com&type=A', false],
      ['google', 'Google', 'dns.google', 'https://dns.google/resolve?name=example.com&type=A', true],
      ['dnssb', 'DNS.SB', 'doh.dns.sb', 'https://doh.dns.sb/dns-query?name=example.com&type=A', false],
      ['alidns', 'AliDNS', 'dns.alidns.com', 'https://dns.alidns.com/resolve?name=example.com&type=A', false],
    ] as const;
    for (const [value, label, , , signed] of providers) {
      await setOption(page, 'dns-tester', 'provider', value);
      await runButton(page).click();
      await expect(outputArea(page)).toHaveValue(
        `example.com  A\n${label}: NOERROR, 0 ms, DNSSEC: ${signed ? 'signed' : 'not signed'}\n\nA 203.0.113.42 (TTL 300)`,
      );
    }

    expect(requests).toEqual(providers.map(([, , host, url]) => ({ host, url, accept: 'application/dns-json' })));
  });

  test('queries every record type and formats each answer', async ({ page }) => {
    await pinPerformanceNow(page);
    const fixtures: Record<string, { number: number; name: string; input: string; data: string; formatted: string }> = {
      A: { number: 1, name: 'example.com', input: 'example.com', data: '203.0.113.42', formatted: 'A 203.0.113.42 (TTL 300)' },
      AAAA: { number: 28, name: 'example.com', input: 'example.com', data: '2001:db8::42', formatted: 'AAAA 2001:db8::42 (TTL 300)' },
      CNAME: { number: 5, name: 'example.com', input: 'example.com', data: 'alias.example.com.', formatted: 'CNAME alias.example.com. (TTL 300)' },
      MX: { number: 15, name: 'example.com', input: 'example.com', data: '10 mail.example.com.', formatted: 'MX 10 mail.example.com. (TTL 300)' },
      NS: { number: 2, name: 'example.com', input: 'example.com', data: 'ns1.example.com.', formatted: 'NS ns1.example.com. (TTL 300)' },
      TXT: { number: 16, name: 'example.com', input: 'example.com', data: '"v=spf1 -all"', formatted: 'TXT v=spf1 -all (TTL 300)' },
      SOA: { number: 6, name: 'example.com', input: 'example.com', data: 'ns1.example.com. hostmaster.example.com. 1 3600 600 604800 300', formatted: 'SOA ns1.example.com. hostmaster.example.com. 1 3600 600 604800 300 (TTL 300)' },
      CAA: { number: 257, name: 'example.com', input: 'example.com', data: '0 issue "letsencrypt.org"', formatted: 'CAA 0 issue "letsencrypt.org" (TTL 300)' },
      SRV: { number: 33, name: 'example.com', input: 'example.com', data: '10 5 443 svc.example.com.', formatted: 'SRV 10 5 443 svc.example.com. (TTL 300)' },
      DS: { number: 43, name: 'example.com', input: 'example.com', data: '12345 13 2 ABCDEF', formatted: 'DS 12345 13 2 ABCDEF (TTL 300)' },
      DNSKEY: { number: 48, name: 'example.com', input: 'example.com', data: '257 3 13 AwEAAQ==', formatted: 'DNSKEY 257 3 13 AwEAAQ== (TTL 300)' },
      PTR: { number: 12, name: '8.4.8.8.in-addr.arpa', input: '8.8.4.8', data: 'host.example.com.', formatted: 'PTR host.example.com. (TTL 300)' },
    };
    const requests: string[] = [];
    let expectedRequest: { name: string; type: string } | null = null;
    await page.route(/^https:\/\/cloudflare-dns\.com\/dns-query\?/, async (route) => {
      const url = new URL(route.request().url());
      expect(url.searchParams.get('name')).toBe(expectedRequest?.name);
      expect(url.searchParams.get('type')).toBe(expectedRequest?.type);
      requests.push(url.href);
      const item = fixtures[expectedRequest?.type ?? ''];
      await fulfillJson(route, {
        Status: 0,
        AD: false,
        Answer: [{ name: `${item.name}.`, type: item.number, TTL: 300, data: item.data }],
      });
    });

    await page.goto('/dns-tester');
    for (const [type, item] of Object.entries(fixtures)) {
      expectedRequest = { name: item.name, type };
      await inputArea(page).fill(item.input);
      await setOption(page, 'dns-tester', 'type', type);
      await runButton(page).click();
      await expect(outputArea(page)).toHaveValue(
        `${item.name}  ${type}\nCloudflare: NOERROR, 0 ms, DNSSEC: not signed\n\n${item.formatted}`,
      );
    }
    expect(requests).toHaveLength(Object.keys(fixtures).length);
  });

  test('filters extra record types, reports an empty answer and explains invalid input', async ({ page }) => {
    await pinPerformanceNow(page);
    let requests = 0;
    let body: unknown = {
      Status: 0,
      AD: false,
      Answer: [
        { name: 'example.com.', type: 5, TTL: 300, data: 'alias.example.com.' },
        { name: 'example.com.', type: 46, TTL: 300, data: 'RRSIG ignored' },
        { name: 'example.com.', type: 1, TTL: 300, data: '203.0.113.42' },
        { name: 'example.com.', type: 16, TTL: 300, data: '"ignored text"' },
      ],
    };
    await page.route(/^https:\/\/cloudflare-dns\.com\/dns-query\?/, async (route) => {
      requests += 1;
      await fulfillJson(route, body);
    });

    await page.goto('/dns-tester');
    await inputArea(page).fill('example.com');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue(
      'example.com  A\nCloudflare: NOERROR, 0 ms, DNSSEC: not signed\n\nCNAME alias.example.com. (TTL 300)\nA 203.0.113.42 (TTL 300)',
    );
    expect(requests).toBe(1);

    body = { Status: 3, AD: false };
    await inputArea(page).fill('nope.example.com');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue(
      'nope.example.com  A\nCloudflare: NXDOMAIN, 0 ms, DNSSEC: not signed\n\nNo records of this type.',
    );
    expect(requests).toBe(2);

    await inputArea(page).fill('8.8.8.8');
    await runButton(page).click();
    await expectNetError(page, 'dns-tester', 'invalid-input');
    await inputArea(page).fill('   ');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue('');
    expect(requests).toBe(2);
  });

  test('shows upstream, malformed and network failures without an answer', async ({ page }) => {
    let mode: 'http' | 'json' | 'abort' = 'http';
    await page.route(/^https:\/\/cloudflare-dns\.com\/dns-query\?/, async (route) => {
      if (mode === 'abort') {
        await route.abort();
      }
      else if (mode === 'http') {
        await fulfillText(route, 'down', 503);
      }
      else {
        await fulfillText(route, JSON.stringify({ Status: 'unknown' }), 200, 'application/json');
      }
    });
    await page.goto('/dns-tester');
    await inputArea(page).fill('example.com');
    await runButton(page).click();
    await expectNetError(page, 'dns-tester', 'upstream-error');
    mode = 'json';
    await runButton(page).click();
    await expectNetError(page, 'dns-tester', 'upstream-error');
    mode = 'abort';
    await runButton(page).click();
    await expectNetError(page, 'dns-tester', 'network');
  });
});

test.describe('globalping ping and route', () => {
  async function routeGlobalping(
    page: Page,
    options: { getStatus?: number; postStatus?: number; result?: unknown[]; abort?: boolean } = {},
  ) {
    const posted: unknown[] = [];
    const gets: string[] = [];
    await page.route(/^https:\/\/api\.globalping\.io\/v1\/measurements(?:\/.*)?$/, async (route) => {
      const request = route.request();
      if (options.abort) {
        await route.abort();
        return;
      }
      if (request.method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            ...CORS,
            'access-control-allow-headers': 'content-type',
            'access-control-allow-methods': 'GET, POST, OPTIONS',
          },
        });
        return;
      }
      if (request.method() === 'POST') {
        posted.push(JSON.parse(request.postData() ?? 'null'));
        await fulfillJson(route, { id: 'fixed-measurement' }, options.postStatus ?? 201);
        return;
      }
      gets.push(request.url());
      if ((options.getStatus ?? 200) !== 200) {
        await fulfillText(route, 'failed', options.getStatus);
        return;
      }
      await fulfillJson(route, {
        status: 'finished',
        results: options.result ?? [
          {
            probe: { country: 'BR', city: 'Sao Paulo', network: 'Fixture Net', asn: 64500 },
            result: { status: 'finished', rawOutput: 'PING ok' },
          },
          {
            probe: { country: 'US', city: 'Ashburn', network: 'Other Net' },
            result: { status: 'failed', rawOutput: 'no reply' },
          },
        ],
      });
    });
    return { posted, gets };
  }

  test('ping uses the default eight countries and prints every probe', async ({ page }) => {
    const { posted, gets } = await routeGlobalping(page);
    await page.goto('/globalping-ping');
    await inputArea(page).fill('https://Example.com/x');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue(
      'example.com\n\n== Sao Paulo, Brazil (Fixture Net, AS64500) [finished]\nPING ok\n\n== Ashburn, United States (Other Net) [failed]\nno reply',
    );
    expect(posted).toEqual([
      {
        type: 'ping',
        target: 'example.com',
        locations: ['BR', 'US', 'DE', 'GB', 'JP', 'AU', 'ZA', 'IN'].map((country) => ({ country })),
        measurementOptions: { packets: 4 },
      },
    ]);
    expect(gets).toEqual(['https://api.globalping.io/v1/measurements/fixed-measurement']);
  });

  test('ping parses the countries option and reports an invalid target without a request', async ({ page }) => {
    const { posted } = await routeGlobalping(page, {
      result: [{ probe: { country: 'DE', city: 'Frankfurt', network: 'Net', asn: 64501 }, result: { status: 'finished', rawOutput: 'PONG' } }],
    });
    await page.goto('/globalping-ping');
    await inputArea(page).fill('example.org');
    await setOption(page, 'globalping-ping', 'countries', 'br, us;de  br x1');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue(
      'example.org\n\n== Frankfurt, Germany (Net, AS64501) [finished]\nPONG',
    );
    expect(posted).toEqual([
      { type: 'ping', target: 'example.org', locations: [{ country: 'BR' }, { country: 'US' }, { country: 'DE' }], measurementOptions: { packets: 4 } },
    ]);

    await inputArea(page).fill('a b');
    await runButton(page).click();
    await expectNetError(page, 'globalping-ping', 'invalid-input');
    await inputArea(page).fill('example.org');
    await setOption(page, 'globalping-ping', 'countries', '');
    await runButton(page).click();
    await expectNetError(page, 'globalping-ping', 'invalid-input');
    expect(posted).toHaveLength(1);
  });

  test('route trace uses the four default countries and ICMP options', async ({ page }) => {
    const { posted, gets } = await routeGlobalping(page, {
      result: [{ probe: { country: 'GB', city: 'London', network: 'Trace Net', asn: 64502 }, result: { status: 'finished', rawOutput: ' 1  203.0.113.1' } }],
    });
    await page.goto('/globalping-mtr');
    await inputArea(page).fill('203.0.113.9');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue('203.0.113.9\n\n== London, United Kingdom (Trace Net, AS64502) [finished]\n1  203.0.113.1');
    expect(posted).toEqual([
      { type: 'mtr', target: '203.0.113.9', locations: ['BR', 'US', 'DE', 'GB'].map((country) => ({ country })), measurementOptions: { protocol: 'ICMP', port: 80 } },
    ]);
    expect(gets).toEqual(['https://api.globalping.io/v1/measurements/fixed-measurement']);
  });

  test('shows network, rate limit and empty-result errors', async ({ page }) => {
    let mode: 'abort' | 'limit' | 'empty' = 'abort';
    const posted: unknown[] = [];
    await page.route(/^https:\/\/api\.globalping\.io\/v1\/measurements(?:\/.*)?$/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            ...CORS,
            'access-control-allow-headers': 'content-type',
            'access-control-allow-methods': 'GET, POST, OPTIONS',
          },
        });
        return;
      }
      if (mode === 'abort') {
        await route.abort();
        return;
      }
      if (request.method() === 'POST') {
        posted.push(JSON.parse(request.postData() ?? 'null'));
        await fulfillJson(route, { id: 'fixed-measurement' }, mode === 'limit' ? 429 : 201);
        return;
      }
      await fulfillJson(route, { status: 'finished', results: [] });
    });
    await page.goto('/globalping-mtr');
    await inputArea(page).fill('example.com');
    await runButton(page).click();
    await expectNetError(page, 'globalping-mtr', 'network');
    mode = 'limit';
    await runButton(page).click();
    await expectNetError(page, 'globalping-mtr', 'upstream-error');
    mode = 'empty';
    await runButton(page).click();
    await expectNetError(page, 'globalping-mtr', 'no-result');
    expect(posted).toHaveLength(2);
  });
});

test.describe('rdap-whois', () => {
  test('domain registration shows all fields, entities and nameservers', async ({ page }) => {
    const requests: { url: string; accept: string | undefined }[] = [];
    await page.route(/^https:\/\/rdap\.org\//, async (route) => {
      const request = route.request();
      requests.push({ url: request.url(), accept: request.headers().accept });
      await fulfillJson(route, {
        ldhName: 'EXAMPLE.COM',
        handle: 'DOM-1',
        status: ['client delete prohibited', 'active'],
        country: 'US',
        events: [
          { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
          { eventAction: 'expiration', eventDate: '2027-08-13T04:00:00Z' },
          { eventAction: 'last changed', eventDate: '2026-01-01T00:00:00Z' },
        ],
        nameservers: [{ ldhName: 'A.IANA-SERVERS.NET.' }, { ldhName: 'B.IANA-SERVERS.NET.' }],
        secureDNS: { delegationSigned: true },
        entities: [
          {
            roles: ['registrar', 'sponsor'],
            vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar']]],
            entities: [
              { roles: ['technical'], handle: 'TECH-1', entities: [{ roles: ['abuse'], handle: 'ABUSE-2' }] },
            ],
          },
          {
            roles: ['registrant'],
            vcardArray: ['vcard', [['fn', {}, 'text', 'Registrant Name']]],
          },
        ],
        port43: 'whois.example',
      });
    });
    await page.goto('/rdap-whois');
    await inputArea(page).fill('example.com');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'Domain: EXAMPLE.COM',
      'Handle: DOM-1',
      'Status: client delete prohibited, active',
      'Country: US',
      'Event registration: 1995-08-14T04:00:00Z',
      'Event expiration: 2027-08-13T04:00:00Z',
      'Event last changed: 2026-01-01T00:00:00Z',
      'Nameservers: a.iana-servers.net., b.iana-servers.net.',
      'DNSSEC: signed',
      'registrar, sponsor: Example Registrar',
      'technical: TECH-1',
      'registrant: Registrant Name',
      'Whois server: whois.example',
    ].join('\n'));
    expect(requests).toEqual([
      { url: 'https://rdap.org/domain/example.com', accept: 'application/rdap+json, application/json' },
    ]);
  });

  test('IP and AS number lookups use the RDAP paths and labels', async ({ page }) => {
    const urls: string[] = [];
    await page.route(/^https:\/\/rdap\.org\//, async (route) => {
      const url = route.request().url();
      urls.push(url);
      if (url === 'https://rdap.org/ip/8.8.8.8') {
        await fulfillJson(route, {
          name: 'GOOGLE',
          handle: 'NET-1',
          status: ['active'],
          startAddress: '8.8.8.0',
          endAddress: '8.8.8.255',
          type: 'DIRECT ALLOCATION',
          country: 'US',
          secureDNS: { delegationSigned: false },
        });
        return;
      }
      await fulfillJson(route, { name: 'GOOGLE', handle: 'AS15169', startAutnum: 15169, endAutnum: 15170 });
    });

    await page.goto('/rdap-whois');
    await inputArea(page).fill('8.8.8.8');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'Name: GOOGLE',
      'Handle: NET-1',
      'Status: active',
      'Range: 8.8.8.0 - 8.8.8.255',
      'Type: DIRECT ALLOCATION',
      'Country: US',
      'DNSSEC: unsigned',
    ].join('\n'));

    await inputArea(page).fill('AS15169');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue('Name: GOOGLE\nHandle: AS15169\nAS range: AS15169 - AS15170');

    await inputArea(page).fill('15169');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue('Name: GOOGLE\nHandle: AS15169\nAS range: AS15169 - AS15170');
    expect(urls).toEqual([
      'https://rdap.org/ip/8.8.8.8',
      'https://rdap.org/autnum/15169',
      'https://rdap.org/autnum/15169',
    ]);
  });

  test('blank input makes no request and bad answers produce clear errors', async ({ page }) => {
    let mode: '404' | 'bad' | 'down' | 'abort' = '404';
    let requests = 0;
    await page.route(/^https:\/\/rdap\.org\//, async (route) => {
      requests += 1;
      if (mode === 'abort') {
        await route.abort();
      }
      else if (mode === '404') {
        await fulfillText(route, '', 404);
      }
      else if (mode === 'down') {
        await fulfillText(route, 'down', 503);
      }
      else {
        await fulfillText(route, 'not json', 200, 'application/json');
      }
    });

    await page.goto('/rdap-whois');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue('');
    expect(requests).toBe(0);

    await inputArea(page).fill('hello world');
    await runButton(page).click();
    await expectNetError(page, 'rdap-whois', 'invalid-input');
    expect(requests).toBe(0);

    await inputArea(page).fill('nope.example');
    await runButton(page).click();
    await expectNetError(page, 'rdap-whois', 'no-result');
    mode = 'bad';
    await runButton(page).click();
    await expectNetError(page, 'rdap-whois', 'upstream-error');
    mode = 'down';
    await runButton(page).click();
    await expectNetError(page, 'rdap-whois', 'upstream-error');
    mode = 'abort';
    await runButton(page).click();
    await expectNetError(page, 'rdap-whois', 'network');
  });
});

test.describe('ipapi-is-lookup', () => {
  test('nested answer prints every row in order', async ({ page }) => {
    const requested: string[] = [];
    await page.route(/^https:\/\/api\.ipapi\.is\//, async (route) => {
      requested.push(route.request().url());
      await fulfillJson(route, {
        ip: '8.8.8.8',
        hostname: 'dns.google',
        rir: 'ARIN',
        asn: { asn: 15169, org: 'Google LLC', route: '8.8.8.0/24', type: 'DIRECT ALLOCATION' },
        company: { name: 'Google LLC', type: 'Hosting' },
        location: {
          country: 'United States',
          country_code: 'US',
          state: 'California',
          city: 'Mountain View',
          timezone: 'America/Los_Angeles',
          latitude: 37.4,
          longitude: -122.1,
        },
        is_datacenter: true,
        is_vpn: false,
        is_proxy: false,
        is_tor: false,
        is_mobile: false,
        is_crawler: false,
        is_abuser: false,
        is_bogon: false,
        abuse: { email: 'abuse@example.test' },
      });
    });
    await page.goto('/ipapi-is-lookup');
    await inputArea(page).fill('8.8.8.8');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'IP: 8.8.8.8',
      'Hostname: dns.google',
      'RIR: ARIN',
      'ASN: AS15169',
      'Organization: Google LLC',
      'Route: 8.8.8.0/24',
      'Network type: DIRECT ALLOCATION',
      'Company: Google LLC',
      'Company type: Hosting',
      'Country: United States (US)',
      'Region: California',
      'City: Mountain View',
      'Timezone: America/Los_Angeles',
      'Coordinates: 37.4, -122.1',
      'Datacenter: yes',
      'VPN: no',
      'Proxy: no',
      'Tor: no',
      'Mobile: no',
      'Crawler: no',
      'Abuser: no',
      'Bogon: no',
      'Abuse contact: abuse@example.test',
    ].join('\n'));
    expect(requested).toEqual(['https://api.ipapi.is/?q=8.8.8.8']);
  });

  test('empty input asks about the visitor and the flat free answer omits unknown flags', async ({ page }) => {
    const requested: string[] = [];
    await page.route(/^https:\/\/api\.ipapi\.is\//, async (route) => {
      requested.push(route.request().url());
      await fulfillJson(route, {
        ip: '1.1.1.1',
        hostname: 'one.one.one.one',
        is_bogon: false,
        company: 'APNIC Research and Development',
        asn: 'AS13335 Cloudflare, Inc.',
        city: 'Brisbane',
        region: 'Queensland',
        country: 'Australia',
        lat: -27.46754,
        lon: 153.02809,
        timezone: 'Australia/Brisbane',
      });
    });
    await page.goto('/ipapi-is-lookup');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'IP: 1.1.1.1',
      'Hostname: one.one.one.one',
      'ASN: AS13335 Cloudflare, Inc.',
      'Company: APNIC Research and Development',
      'Country: Australia',
      'Region: Queensland',
      'City: Brisbane',
      'Timezone: Australia/Brisbane',
      'Coordinates: -27.46754, 153.02809',
      'Bogon: no',
    ].join('\n'));
    expect(requested).toEqual(['https://api.ipapi.is/']);
  });

  test('rejects non-IP input and reports API and network failures', async ({ page }) => {
    let mode: 'bogon' | 'down' | 'abort' = 'bogon';
    let requests = 0;
    await page.route(/^https:\/\/api\.ipapi\.is\//, async (route) => {
      requests += 1;
      if (mode === 'abort') {
        await route.abort();
      }
      else if (mode === 'down') {
        await fulfillText(route, 'down', 503);
      }
      else {
        await fulfillJson(route, { error: 'bogon' });
      }
    });
    await page.goto('/ipapi-is-lookup');
    await inputArea(page).fill('example.com');
    await runButton(page).click();
    await expectNetError(page, 'ipapi-is-lookup', 'invalid-input');
    expect(requests).toBe(0);

    await inputArea(page).fill('10.0.0.1');
    await runButton(page).click();
    await expectNetError(page, 'ipapi-is-lookup', 'no-result');
    mode = 'down';
    await runButton(page).click();
    await expectNetError(page, 'ipapi-is-lookup', 'upstream-error');
    mode = 'abort';
    await runButton(page).click();
    await expectNetError(page, 'ipapi-is-lookup', 'network');
  });
});

test.describe('my-ip', () => {
  async function installMyIpRoutes(
    page: Page,
    options: { ipv4?: string | null; ipv6?: string | null; details?: unknown; fail4?: boolean; fail6?: boolean },
  ) {
    const requested: string[] = [];
    await page.route(/^https:\/\/(?:api4\.ipify\.org|api6\.ipify\.org|api\.ipapi\.is)\//, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      requested.push(url.href);
      if (url.hostname === 'api4.ipify.org') {
        if (options.fail4) {
          await route.abort();
        }
        else {
          await fulfillJson(route, options.ipv4 === undefined ? { ip: '203.0.113.7' } : options.ipv4 === null ? {} : { ip: options.ipv4 });
        }
        return;
      }
      if (url.hostname === 'api6.ipify.org') {
        if (options.fail6) {
          await route.abort();
        }
        else {
          await fulfillJson(route, options.ipv6 === undefined ? { ip: '2001:db8::7' } : options.ipv6 === null ? {} : { ip: options.ipv6 });
        }
        return;
      }
      await fulfillJson(route, options.details ?? { ip: '203.0.113.7', asn: 'AS64500 Example Net', country: 'Brazil', city: 'Recife' });
    });
    return requested;
  }

  test('auto-runs and shows both addresses, place and network', async ({ page }) => {
    const requested = await installMyIpRoutes(page, {});
    await page.goto('/my-ip');
    await expect(outputArea(page)).toHaveValue(
      'IPv4: 203.0.113.7\nIPv6: 2001:db8::7\nCountry: Brazil\nCity: Recife\nNetwork: AS64500 Example Net',
    );
    await expect(page.locator('[data-test=input]')).toHaveCount(0);
    expect(requested.sort()).toEqual([
      'https://api.ipapi.is/?q=203.0.113.7',
      'https://api4.ipify.org/?format=json',
      'https://api6.ipify.org/?format=json',
    ]);
  });

  test('shows not detected for a missing family and reads nested owner data from the IPv6 address', async ({ page }) => {
    const requested = await installMyIpRoutes(page, {
      ipv4: '2001:db8::7',
      ipv6: '2001:db8::7',
      details: { ip: '2001:db8::7', asn: { asn: 15169, org: 'Google LLC' }, location: { country: 'United States', city: 'Mountain View' } },
    });
    await page.goto('/my-ip');
    await expect(outputArea(page)).toHaveValue(
      'IPv4: not detected\nIPv6: 2001:db8::7\nCountry: United States\nCity: Mountain View\nNetwork: AS15169 Google LLC',
    );
    expect(requested).toContain('https://api.ipapi.is/?q=2001%3Adb8%3A%3A7');
  });

  test('hides details when the owner API failed and shows a network error when both families fail', async ({ page }) => {
    await installMyIpRoutes(page, { ipv6: null, details: { error: 'x' } });
    await page.goto('/my-ip');
    await expect(outputArea(page)).toHaveValue('IPv4: 203.0.113.7\nIPv6: not detected');

    const page2 = await page.context().newPage();
    await installMyIpRoutes(page2, { fail4: true, fail6: true });
    await page2.goto('/my-ip');
    await expectNetError(page2, 'my-ip', 'network');
    await page2.close();
  });
});

test.describe('rule-test', () => {
  test('shows every site, missing fields and the number of distinct addresses', async ({ page }) => {
    const requested: string[] = [];
    await page.route(/^https:\/\/ptest-(1[0-2]|[1-9])\.ipcheck\.ing\/cdn-cgi\/trace$/, async (route) => {
      const url = new URL(route.request().url());
      requested.push(url.href);
      const index = Number(/^ptest-(\d+)\./.exec(url.hostname)?.[1]);
      if (index >= 9) {
        await route.abort();
        return;
      }
      if (index === 7) {
        await fulfillText(route, 'not a trace');
        return;
      }
      if (index === 8) {
        await fulfillText(route, 'down', 500);
        return;
      }
      const trace = index <= 3
        ? 'ip=203.0.113.9\nloc=BR\ncolo=GRU\n'
        : index === 4
          ? 'ip=203.0.113.9\n'
          : index === 5
            ? 'ip=198.51.100.7\nloc=US\n'
            : 'ip=198.51.100.7\nloc=US\ncolo=IAD\n';
      await fulfillText(route, trace);
    });

    await page.goto('/rule-test');
    await runButton(page).click();
    const expected = [
      ...Array.from({ length: 12 }, (_, i) => {
        const host = `ptest-${i + 1}.ipcheck.ing`;
        if (i <= 2) {
          return `${host}: 203.0.113.9 (BR, GRU)`;
        }
        if (i === 3) {
          return `${host}: 203.0.113.9 (?)`;
        }
        if (i === 4) {
          return `${host}: 198.51.100.7 (US)`;
        }
        if (i === 5) {
          return `${host}: 198.51.100.7 (US, IAD)`;
        }
        return `${host}: no answer`;
      }),
      '',
      '2 different IP address(es) seen.',
    ];
    await expect(outputArea(page)).toHaveValue(expected.join('\n'));
    expect(requested).toHaveLength(12);
  });

  test('reports a network error when no test site answers', async ({ page }) => {
    let requests = 0;
    await page.route(/^https:\/\/ptest-(1[0-2]|[1-9])\.ipcheck\.ing\/cdn-cgi\/trace$/, async (route) => {
      requests += 1;
      await route.abort();
    });
    await page.goto('/rule-test');
    await runButton(page).click();
    await expectNetError(page, 'rule-test', 'network');
    expect(requests).toBe(12);
  });
});

test.describe('speed-test', () => {
  type SpeedCall = { method: string; url: string; bodyLength: number };

  async function installSpeedFetch(page: Page) {
    await page.addInitScript(() => {
      const speedWindow = window as Window & { __speedCalls?: SpeedCall[] };
      const calls: SpeedCall[] = speedWindow.__speedCalls = [];
      let virtualTime = 1000;
      const latencyDurations = [10, 20, 30, 40, 50, 40, 30, 20, 10, 20];
      let latencyIndex = 0;
      const downBody = new Uint8Array(1_000_000);
      const realFetch = window.fetch.bind(window);
      Object.defineProperty(performance, 'now', { configurable: true, value: () => virtualTime });
      window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (!url.startsWith('https://speed.cloudflare.com/')) {
          return realFetch(input, init);
        }
        const method = init?.method ?? 'GET';
        const body = init?.body as Uint8Array | undefined;
        calls.push({ method, url, bodyLength: body?.byteLength ?? 0 });
        if (url.endsWith('/cdn-cgi/trace')) {
          return new Response('ip=198.51.100.7\nloc=BR\ncolo=GRU\n', { status: 200 });
        }
        if (method === 'POST') {
          virtualTime += 250;
          return new Response('ok', { status: 200 });
        }
        const bytes = Number(new URL(url).searchParams.get('bytes'));
        if (bytes === 0) {
          virtualTime += latencyDurations[latencyIndex++];
          return new Response(new Uint8Array(0), { status: 200 });
        }
        virtualTime += 100;
        return new Response(downBody, { status: 200 });
      }) as typeof window.fetch;
    });
  }

  function expectedCalls(down: number): SpeedCall[] {
    return [
      ...Array.from({ length: 10 }, () => ({ method: 'GET', url: 'https://speed.cloudflare.com/__down?bytes=0', bodyLength: 0 })),
      ...Array.from({ length: 3 }, () => ({ method: 'GET', url: `https://speed.cloudflare.com/__down?bytes=${down}`, bodyLength: 0 })),
      ...Array.from({ length: 3 }, () => ({ method: 'POST', url: 'https://speed.cloudflare.com/__up', bodyLength: 0 })),
      { method: 'GET', url: 'https://speed.cloudflare.com/cdn-cgi/trace', bodyLength: 0 },
    ];
  }

  const expectedOutput = (upload: string) => [
    'Download: 80.0 Mbps',
    `Upload: ${upload} Mbps`,
    'Delay: 25 ms',
    'Variation in the delay: 10.0 ms',
    'Seen as: 198.51.100.7, BR, GRU',
  ].join('\n');

  test('default medium size measures download, upload, delay and jitter', async ({ page }) => {
    await installSpeedFetch(page);
    await page.goto('/speed-test');
    await expect(runButton(page)).toHaveText(en['speed-test'].action);
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue(expectedOutput('256.0'));
    const calls = await page.evaluate(() => (window as Window & { __speedCalls?: SpeedCall[] }).__speedCalls);
    const expected = expectedCalls(25_000_000);
    expected.filter((call) => call.method === 'POST').forEach((call) => { call.bodyLength = 8_000_000; });
    expect(calls).toEqual(expected);
  });

  for (const [size, down, up, upload] of [
    ['small', 5_000_000, 2_000_000, '64.0'],
    ['large', 100_000_000, 25_000_000, '800.0'],
  ] as const) {
    test(`${size} size sends its payload sizes and reports its upload rate`, async ({ page }) => {
      await installSpeedFetch(page);
      await page.goto('/speed-test');
      await setOption(page, 'speed-test', 'size', size);
      await runButton(page).click();
      await expect(outputArea(page)).toHaveValue(expectedOutput(upload));
      const calls = await page.evaluate(() => (window as Window & { __speedCalls?: SpeedCall[] }).__speedCalls);
      const expected = expectedCalls(down);
      expected.filter((call) => call.method === 'POST').forEach((call) => { call.bodyLength = up; });
      expect(calls).toEqual(expected);
    });
  }

  test('shows network and upstream errors without an answer', async ({ page }) => {
    let mode: 'abort' | 'down' = 'abort';
    await page.route('https://speed.cloudflare.com/**', async (route) => {
      if (mode === 'abort') {
        await route.abort();
        return;
      }
      const url = new URL(route.request().url());
      if (url.pathname === '/__down' && url.searchParams.get('bytes') !== '0') {
        await route.fulfill({ status: 503, headers: CORS, body: 'down' });
        return;
      }
      await route.fulfill({ status: 200, headers: CORS, body: '' });
    });
    await page.goto('/speed-test');
    await runButton(page).click();
    await expectNetError(page, 'speed-test', 'network');
    mode = 'down';
    await runButton(page).click();
    await expectNetError(page, 'speed-test', 'upstream-error');
  });
});

test.describe('dns-leak-test', () => {
  let shapeErrors: string[] = [];
  let attemptCounts: Record<string, number> = {};
  let requestedUrls: string[] = [];
  let failMyipstack = false;

  async function installLeakRoutes(page: Page) {
    shapeErrors = [];
    attemptCounts = {};
    requestedUrls = [];
    await page.route(/^https:\/\//, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const host = url.hostname;
      requestedUrls.push(request.url());
      const count = (key: string) => {
        attemptCounts[key] = (attemptCounts[key] ?? 0) + 1;
        return attemptCounts[key];
      };

      if (host === 'api.ipapi.is') {
        const ip = url.searchParams.get('q');
        if (ip === '9.9.9.9') {
          await fulfillJson(route, { asn: 'AS19281 Quad9', country: 'Switzerland' });
        }
        else if (ip === '1.1.1.1') {
          await fulfillJson(route, { asn: { org: 'Cloudflare' }, location: { country_code: 'US' } });
        }
        else {
          await fulfillText(route, 'failed', 500);
        }
        return;
      }
      if (host === 'bash.ws' || host.endsWith('.bash.ws')) {
        if (host === 'bash.ws' && url.pathname === '/id') {
          await fulfillText(route, 'abc123');
        }
        else if (host.endsWith('.bash.ws') && url.pathname === '/css/z.css') {
          await fulfillText(route, '');
        }
        else if (host === 'bash.ws' && url.pathname === '/dnsleak/test/abc123') {
          await fulfillJson(route, [{ type: 'ip', ip: '8.8.8.8' }, { type: 'dns', ip: '9.9.9.9' }, { type: 'dns', ip: '1.1.1.1' }]);
        }
        else {
          shapeErrors.push(`unexpected bash.ws request: ${request.url()}`);
          await route.abort();
        }
        return;
      }
      if (host.endsWith('.dns4.browserleaks.net')) {
        if (!/^[a-z0-9]{12}\.dns4\.browserleaks\.net$/.test(host)) {
          shapeErrors.push(`browserleaks host: ${host}`);
        }
        await fulfillJson(route, { '8.8.8.8': [], '9.9.9.9': ['x'], '1.1.1.1': ['y'] });
        return;
      }
      if (host.endsWith('-1.ipleak.net')) {
        if (!/^[a-z0-9]{40}-1\.ipleak\.net$/.test(host) || url.pathname !== '/dnsdetection/') {
          shapeErrors.push(`ipleak url: ${request.url()}`);
        }
        await fulfillJson(route, { ip: { '1.1.1.1': 2, '2.2.2.2': 5 } });
        return;
      }
      if (host.endsWith('.u.fastly-analytics.com')) {
        if (!/^\d+[a-z0-9]{9}\.u\.fastly-analytics\.com$/.test(host) || url.pathname !== '/debug_resolver') {
          shapeErrors.push(`fastly url: ${request.url()}`);
        }
        await fulfillJson(route, { dns_resolver_info: { ip: '9.9.9.9' } });
        return;
      }
      if (host.endsWith('.map.help.every1dns.net')) {
        if (!/^[0-9a-f-]{36}\.map\.help\.every1dns\.net$/.test(host)) {
          shapeErrors.push(`every1dns host: ${host}`);
        }
        const attempt = count('every1dns');
        await fulfillJson(route, attempt === 1 ? { ip: 'not-an-ip' } : { ip: '9.9.9.9' });
        return;
      }
      if (host.endsWith('.edns.ip-api.com')) {
        if (!/^\d+[a-z0-9]{9}\.edns\.ip-api\.com$/.test(host) || url.pathname !== '/json') {
          shapeErrors.push(`ip-api url: ${request.url()}`);
        }
        await fulfillJson(route, { dns: { ip: '9.9.9.9' } });
        return;
      }
      if (host.endsWith('.dns.myipstack.com')) {
        count('myipstack');
        if (failMyipstack) {
          await route.abort();
          return;
        }
        const label = url.searchParams.get('name') ?? '';
        if (!/^\d+[a-z0-9]{9}$/.test(label) || !host.startsWith(`${label}.`)) {
          shapeErrors.push(`myipstack url: ${request.url()}`);
        }
        await fulfillText(route, `${label}:9.9.9.9:53`);
        return;
      }
      shapeErrors.push(`unexpected request: ${request.url()}`);
      await route.abort();
    });
  }

  test('does not intercept an unrelated hostname with the ipleak suffix', async ({ page }) => {
    const url = `https://attacker-${'a'.repeat(40)}-1.ipleak.net/dnsdetection/`;
    await installLeakRoutes(page);
    await expect(page.goto(url)).rejects.toThrow();
    expect(shapeErrors).toEqual([`unexpected request: ${url}`]);
  });

  test('shows every provider, retries one answer and summarises owners', async ({ page }) => {
    failMyipstack = false;
    await installLeakRoutes(page);
    await page.goto('/dns-leak-test');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'bash.ws: 9.9.9.9 (Quad9, Switzerland)',
      'browserleaks.net: 1.1.1.1 (Cloudflare, US)',
      'ipleak.net: 2.2.2.2',
      'fastly.com: 9.9.9.9 (Quad9, Switzerland)',
      'every1dns.net: 9.9.9.9 (Quad9, Switzerland)',
      'ip-api.com: 9.9.9.9 (Quad9, Switzerland)',
      'dns.myipstack.com: 9.9.9.9 (Quad9, Switzerland)',
      '',
      '3 different DNS server(s) seen. Owners: Quad9, Cloudflare.',
    ].join('\n'));
    expect(attemptCounts.every1dns).toBe(2);
    expect(shapeErrors).toEqual([]);
    expect(requestedUrls).toContain('https://api.ipapi.is/?q=9.9.9.9');
    expect(requestedUrls).toContain('https://api.ipapi.is/?q=1.1.1.1');
    expect(requestedUrls).toContain('https://api.ipapi.is/?q=2.2.2.2');
  });

  test('marks a provider as no answer after two attempts and reports network when all fail', async ({ page }) => {
    failMyipstack = true;
    await installLeakRoutes(page);
    await page.goto('/dns-leak-test');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'bash.ws: 9.9.9.9 (Quad9, Switzerland)',
      'browserleaks.net: 1.1.1.1 (Cloudflare, US)',
      'ipleak.net: 2.2.2.2',
      'fastly.com: 9.9.9.9 (Quad9, Switzerland)',
      'every1dns.net: 9.9.9.9 (Quad9, Switzerland)',
      'ip-api.com: 9.9.9.9 (Quad9, Switzerland)',
      'dns.myipstack.com: no answer',
      '',
      '3 different DNS server(s) seen. Owners: Quad9, Cloudflare.',
    ].join('\n'));
    expect(attemptCounts.myipstack).toBe(2);
    expect(shapeErrors).toEqual([]);

    const page2 = await page.context().newPage();
    let failedRequests = 0;
    await page2.route(/^https:\/\//, async (route) => {
      failedRequests += 1;
      await route.abort();
    });
    await page2.goto('/dns-leak-test');
    await page2.locator('[data-test=run]').click();
    await expectNetError(page2, 'dns-leak-test', 'network');
    expect(failedRequests).toBeGreaterThan(0);
    await page2.close();
  });
});

test.describe('webrtc-leak-test', () => {
  type Scenario =
    | { kind: 'answer'; lines: string[]; end?: boolean }
    | { kind: 'unavailable' };

  async function installWebrtc(
    page: Page,
    scenarios: Record<string, Scenario>,
    options: { webIp?: string; failWebIp?: boolean } = {},
  ) {
    await page.addInitScript((fixtures: Record<string, Scenario>) => {
      const stats = { created: [] as string[], closed: [] as string[] };
      (window as any).__webrtcStats = stats;
      let nextId = 1;
      function makeConnection(config: RTCConfiguration) {
        const urls = config.iceServers?.[0]?.urls;
        const server = String(Array.isArray(urls) ? urls[0] : urls).replace(/^stun:/, '');
        const scenario = fixtures[server];
        stats.created.push(server);
        const close = () => {
          stats.closed.push(server);
        };
        if (!scenario || scenario.kind === 'unavailable') {
          return { close };
        }
        const pc: any = {
          onicecandidate: null,
          close,
          createDataChannel() {
            return {};
          },
          createOffer() {
            return Promise.resolve({ type: 'offer', sdp: `v=0\r\no=- ${nextId++} 1 IN IP4 0.0.0.0` });
          },
          setLocalDescription() {
            for (const line of scenario.lines) {
              pc.onicecandidate?.({ candidate: { candidate: line } });
            }
            if (scenario.end) {
              pc.onicecandidate?.({ candidate: null });
            }
            return Promise.resolve();
          },
        };
        return pc;
      }
      Object.defineProperty(window, 'RTCPeerConnection', { configurable: true, value: makeConnection });
    }, scenarios);

    const requested: string[] = [];
    await page.route(/^https:\/\/api4\.ipify\.org/, async (route) => {
      requested.push(route.request().url());
      if (options.failWebIp) {
        await route.abort();
        return;
      }
      await fulfillJson(route, { ip: options.webIp ?? '203.0.113.5' });
    });
    return requested;
  }

  const servers = [
    'stun.l.google.com:19302',
    'stun.cloudflare.com',
    'global.stun.twilio.com',
    'stun.voip.blackberry.com:3478',
  ];

  test('shows the same address, labels NAT types, lists local addresses and ignores mDNS names', async ({ page }) => {
    const scenarios: Record<string, Scenario> = {
      'stun.l.google.com:19302': {
        kind: 'answer',
        lines: [
          'candidate:1 1 udp 2122260223 192.168.1.10 54321 typ host',
          'candidate:2 1 udp 2122260223 abcdef12-3456.local 54321 typ host',
          'candidate:3 1 udp 1686052607 203.0.113.5 3478 typ prflx raddr 192.168.1.10 rport 54321',
        ],
      },
      'stun.cloudflare.com': {
        kind: 'answer',
        lines: [
          'candidate:4 1 udp 2122260223 192.168.1.20 54321 typ host',
          'candidate:5 1 udp 1686052607 203.0.113.5 3478 typ srflx raddr 192.168.1.20 rport 54321',
        ],
      },
      'global.stun.twilio.com': {
        kind: 'answer',
        lines: [
          'candidate:6 1 udp 2122260223 192.168.1.10 54321 typ host',
          'candidate:7 1 udp 2122260223 host.local 54321 typ host',
          'candidate:8 1 udp 1686052607 203.0.113.5 3478 typ srflx raddr 192.168.1.10 rport 54321',
        ],
      },
      'stun.voip.blackberry.com:3478': {
        kind: 'answer',
        lines: ['candidate:9 1 udp 1686052607 203.0.113.5 3478 typ srflx raddr 0.0.0.0 rport 0'],
      },
    };
    const requested = await installWebrtc(page, scenarios, { webIp: '203.0.113.5' });
    await page.goto('/webrtc-leak-test');
    await expect(page.locator('[data-test=input]')).toHaveCount(0);
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'stun.l.google.com:19302: 203.0.113.5 (symmetric NAT)',
      'stun.cloudflare.com: 203.0.113.5 (behind NAT)',
      'global.stun.twilio.com: 203.0.113.5 (behind NAT)',
      'stun.voip.blackberry.com:3478: 203.0.113.5 (behind NAT)',
      '',
      'Address websites see: 203.0.113.5',
      'Addresses of this device: 192.168.1.10, 192.168.1.20',
      'No leak: WebRTC shows 203.0.113.5, the same address websites see.',
    ].join('\n'));
    expect(requested).toEqual(['https://api4.ipify.org/?format=json']);
    expect(await page.evaluate(() => (window as any).__webrtcStats)).toEqual({
      created: servers,
      closed: servers,
    });
  });

  test('reports a leak with several STUN addresses and a timed out server', async ({ page }) => {
    const scenarios: Record<string, Scenario> = {
      'stun.l.google.com:19302': {
        kind: 'answer',
        lines: ['candidate:1 1 udp 1686052607 198.51.100.1 3478 typ srflx raddr 10.0.0.5 rport 54321'],
      },
      'stun.cloudflare.com': {
        kind: 'answer',
        lines: ['candidate:2 1 udp 1686052607 198.51.100.2 3478 typ prflx raddr 10.0.0.5 rport 54321'],
      },
      'global.stun.twilio.com': { kind: 'answer', lines: [], end: true },
      'stun.voip.blackberry.com:3478': {
        kind: 'answer',
        lines: ['candidate:3 1 udp 1686052607 198.51.100.1 3478 typ srflx raddr 10.0.0.5 rport 54321'],
      },
    };
    await installWebrtc(page, scenarios, { webIp: '203.0.113.1' });
    await page.goto('/webrtc-leak-test');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'stun.l.google.com:19302: 198.51.100.1 (behind NAT)',
      'stun.cloudflare.com: 198.51.100.2 (symmetric NAT)',
      'global.stun.twilio.com: no answer',
      'stun.voip.blackberry.com:3478: 198.51.100.1 (behind NAT)',
      '',
      'Address websites see: 203.0.113.1',
      '',
      'Possible leak: WebRTC shows 198.51.100.1, 198.51.100.2, which is not the address websites see.',
    ].join('\n'));
    expect(await page.evaluate(() => (window as any).__webrtcStats)).toEqual({
      created: servers,
      closed: servers,
    });
  });

  test('explains blocked WebRTC and an unreadable website address when every server is unavailable', async ({ page }) => {
    const scenarios: Record<string, Scenario> = Object.fromEntries(
      servers.map((server) => [server, { kind: 'unavailable' }]),
    );
    await installWebrtc(page, scenarios, { failWebIp: true });
    await page.goto('/webrtc-leak-test');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'stun.l.google.com:19302: WebRTC is blocked or missing',
      'stun.cloudflare.com: WebRTC is blocked or missing',
      'global.stun.twilio.com: WebRTC is blocked or missing',
      'stun.voip.blackberry.com:3478: WebRTC is blocked or missing',
      '',
      'Could not read the address websites see.',
      '',
      'WebRTC is blocked in this browser, so nothing leaks through it.',
    ].join('\n'));
    expect(await page.evaluate(() => (window as any).__webrtcStats)).toEqual({
      created: servers,
      closed: servers,
    });
  });

  test('reports that no STUN server answered and never prints an empty local list', async ({ page }) => {
    const scenarios: Record<string, Scenario> = Object.fromEntries(
      servers.map((server) => [server, { kind: 'answer', lines: [], end: true }]),
    );
    await installWebrtc(page, scenarios, { failWebIp: true });
    await page.goto('/webrtc-leak-test');
    await runButton(page).click();
    await expect(outputArea(page)).toHaveValue([
      'stun.l.google.com:19302: no answer',
      'stun.cloudflare.com: no answer',
      'global.stun.twilio.com: no answer',
      'stun.voip.blackberry.com:3478: no answer',
      '',
      'Could not read the address websites see.',
      '',
      'No STUN server answered, so no address was found.',
    ].join('\n'));
    expect(await page.evaluate(() => (window as any).__webrtcStats)).toEqual({
      created: servers,
      closed: servers,
    });
  });
});
