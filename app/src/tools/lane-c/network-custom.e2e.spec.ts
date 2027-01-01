import { readFileSync } from 'node:fs';
import { type Locator, type Page, type Route, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8')).tools as Record<string, any>;
const texts = (tool: string) => en[tool].texts;
const serverErrors = en['server-api'].errors;

const CORS = {
  'access-control-allow-origin': '*',
  'cross-origin-resource-policy': 'cross-origin',
};

async function fulfillJson(route: Route, body: unknown, status = 200, headers: Record<string, string> = {}) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: { ...headers },
    body: JSON.stringify(body),
  });
}

async function fulfillCloudflare(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: CORS,
    body: JSON.stringify(body),
  });
}

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function setNumberInput(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function chooseNativeSelect(page: Page, select: Locator, option: string) {
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select).toContainText(option);
}

function labeledInput(scope: Page | Locator, page: Page, label: string) {
  return scope
    .locator('.c-input-text')
    .filter({ has: page.locator('.label').getByText(label, { exact: true }) })
    .locator('input');
}

function card(page: Page, title: string) {
  return page
    .locator('.c-card')
    .filter({ has: page.locator('.c-card-title').getByText(title, { exact: true }) });
}

function normalizeText(value: string) {
  return value.replace(/\u00a0/g, ' ').replace(/\r/g, '').trim();
}

interface ApiRequest {
  path: string;
  body: any;
  method: string;
  contentType: string | undefined;
}

async function interceptApi(
  page: Page,
  handler: (request: ApiRequest, route: Route) => Promise<void> | void,
) {
  const requests: ApiRequest[] = [];
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/v1/stats/')) {
      // Tool-open analytics is optional and fires on every page load; it is not part of the tool under test.
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    const postData = request.postData();
    const entry: ApiRequest = {
      path: url.pathname.split('/api/v1/')[1] ?? '',
      body: postData ? JSON.parse(postData) : null,
      method: request.method(),
      contentType: request.headers()['content-type'],
    };
    requests.push(entry);
    await handler(entry, route);
  });
  return requests;
}

test.describe('dnsbl-checker', () => {
  const title = texts('dnsbl-checker')['title-dnsbl-multi-checker'];
  const dnsbls = [
    'zen.spamhaus.org',
    'bl.spamcop.net',
    'b.barracudacentral.org',
    'dnsbl.sorbs.net',
    'psbl.surriel.com',
    'dnsbl.dronebl.org',
    'ubl.unsubscore.com',
    'cbl.abuseat.org',
    'dnsbl-1.uceprotect.net',
    'dnsbl-2.uceprotect.net',
    'dnsbl-3.uceprotect.net',
    'rbl.spamlab.com',
    'dnsbl.inps.de',
    'ix.dnsbl.manitu.net',
    'hostkarma.junkemailfilter.com',
    'rbl.realtimeblacklist.com',
    'spamrbl.imp.ch',
    'dnsbl.justspam.org',
    'db.wpbl.info',
    'dnsbl.kempt.net',
    'rbl.efnetrbl.org',
    'tor.dnsbl.sectoor.de',
    'short.rbl.jp',
    'rbl.megarbl.net',
    'rbl.spamrats.com',
    'rbl.blocklist.de',
    'dnsbl.cyberlogic.net',
    'spam.dnsbl.sorbs.net',
    'smtp.dnsbl.sorbs.net',
    'web.dnsbl.sorbs.net',
    'zombie.dnsbl.sorbs.net',
    'http.dnsbl.sorbs.net',
    'misc.dnsbl.sorbs.net',
    'dnsbl.spfbl.net',
    'dnsbl.suomispam.net',
    'dnsbl.nordspam.com',
    'dnsbl.fabel.dk',
    'dnsbl.abuse.ro',
    'dnsbl.antispam.or.id',
  ];

  test('checks every DNSBL for a direct IPv4, formats listed and clean rows and filters listed only', async ({ page }) => {
    const requests: { url: string; accept: string | undefined }[] = [];
    await page.route(/^https:\/\/cloudflare-dns\.com\/dns-query\?/, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      requests.push({ url: request.url(), accept: request.headers().accept });
      const name = url.searchParams.get('name') ?? '';
      if (name === '9.113.0.203.zen.spamhaus.org') {
        await fulfillCloudflare(route, { Answer: [{ type: 4, data: '127.255.255.254' }] });
      }
      else if (name === '9.113.0.203.bl.spamcop.net') {
        await fulfillCloudflare(route, { Answer: [{ type: 1, data: '127.0.0.2' }] });
      }
      else if (name === '9.113.0.203.b.barracudacentral.org') {
        await fulfillCloudflare(route, {
          Answer: [{ type: 1, data: '127.0.0.3' }, { type: 1, data: '127.0.0.4' }],
        });
      }
      else if (name === '9.113.0.203.psbl.surriel.com') {
        await route.abort();
      }
      else {
        await fulfillCloudflare(route, {});
      }
    });

    await page.goto('/dnsbl-checker');
    await expect(page.locator('.n-card-header__main')).toHaveText(title);
    const input = page.getByPlaceholder(texts('dnsbl-checker')['placeholder-enter-ip-or-domain'], { exact: true });
    const check = page.getByRole('button', { name: texts('dnsbl-checker')['tag-check-all'], exact: true });
    const resolvedIp = labeledInput(page, page, texts('dnsbl-checker')['label-resolved-ip']);

    await check.click();
    expect(requests).toEqual([]);
    await expect(page.locator('.n-data-table')).toHaveCount(0);
    await expect(resolvedIp).toHaveValue('');

    await input.fill('203.0.113.9');
    await check.click();
    await expect(page.locator('.n-data-table-thead th')).toHaveText(['DNSBL', 'Description', 'Listed', 'Response']);
    const rows = page.locator('.n-data-table-tbody tr');
    await expect(rows).toHaveCount(39);
    await expect(resolvedIp).toHaveValue('203.0.113.9');

    expect(requests).toHaveLength(39);
    expect(requests.every((request) => request.accept === 'application/dns-json')).toBe(true);
    expect(requests.map((request) => new URL(request.url).searchParams.get('name'))).toEqual(
      dnsbls.map((dnsbl) => `9.113.0.203.${dnsbl}`),
    );
    expect(requests.every((request) => request.url === `https://cloudflare-dns.com/dns-query?name=${new URL(request.url).searchParams.get('name')}`)).toBe(true);

    const spamhaus = rows.filter({ has: page.locator('td:first-child').getByText('zen.spamhaus.org', { exact: true }) });
    await expect(spamhaus).toHaveClass(/listed-row/);
    await expect(spamhaus.locator('td')).toHaveText([
      'zen.spamhaus.org',
      'Combines Spamhaus SBL, XBL, and PBL for spam and exploits',
      '🚫 Listed',
      'Rejected DNS Query by SpamHaus',
    ]);
    const spamcop = rows.filter({ has: page.locator('td:first-child').getByText('bl.spamcop.net', { exact: true }) });
    await expect(spamcop).toHaveClass(/listed-row/);
    await expect(spamcop.locator('td')).toHaveText([
      'bl.spamcop.net',
      'SpamCop’s dynamic spam reporting list',
      '🚫 Listed',
      '127.0.0.2',
    ]);
    const barracuda = rows.filter({ has: page.locator('td:first-child').getByText('b.barracudacentral.org', { exact: true }) });
    await expect(barracuda).toHaveClass(/listed-row/);
    await expect(barracuda.locator('td').nth(3)).toHaveText('127.0.0.3, 127.0.0.4');
    const clean = rows.filter({ has: page.locator('td:first-child').getByText('dnsbl.sorbs.net', { exact: true }) });
    await expect(clean).toHaveClass(/clean-row/);
    await expect(clean.locator('td')).toHaveText([
      'dnsbl.sorbs.net',
      'SORBS aggregate list for spam and relays',
      '✅ Not Listed',
      'No listing',
    ]);
    const failed = rows.filter({ has: page.locator('td:first-child').getByText('psbl.surriel.com', { exact: true }) });
    await expect(failed).toHaveClass(/clean-row/);
    await expect(failed.locator('td').nth(2)).toHaveText('✅ Not Listed');
    await expect(failed.locator('td').nth(3)).toContainText('Failed to fetch');
    await expect(page.locator('.n-data-table-tbody tr.listed-row')).toHaveCount(3);

    const showListed = formItem(page, texts('dnsbl-checker')['label-show-listed-only']).locator('.n-switch');
    await showListed.click();
    await expect(showListed).toHaveClass(/n-switch--active/);
    await expect(rows).toHaveCount(3);
    await expect(rows.filter({ has: page.locator('td:first-child').getByText('dnsbl.sorbs.net', { exact: true }) })).toHaveCount(0);
    await expect(page.locator('.n-data-table-tbody tr')).toHaveText([
      /zen\.spamhaus\.org.*Rejected DNS Query by SpamHaus/s,
      /bl\.spamcop\.net.*127\.0\.0\.2/s,
      /b\.barracudacentral\.org.*127\.0\.0\.3, 127\.0\.0\.4/s,
    ]);

    await showListed.click();
    await expect(page.locator('.n-data-table-tbody tr')).toHaveCount(39);
  });

  test('resolves a domain to its first A record and reports an unresolvable name without checking DNSBLs', async ({ page }) => {
    const requests: { url: string; accept: string | undefined }[] = [];
    let resolveMode: 'ok' | 'empty' | 'invalidJson' = 'ok';
    await page.route(/^https:\/\/cloudflare-dns\.com\/dns-query\?/, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      requests.push({ url: request.url(), accept: request.headers().accept });
      const name = url.searchParams.get('name') ?? '';
      if (!name.startsWith('9.113.0.203.')) {
        if (resolveMode === 'ok') {
          await fulfillCloudflare(route, {
            Answer: [
              { type: 5, data: 'alias.example.com.' },
              { type: 1, data: '203.0.113.9' },
              { type: 1, data: '203.0.113.10' },
            ],
          });
        }
        else if (resolveMode === 'empty') {
          await fulfillCloudflare(route, { Answer: [] });
        }
        else {
          await route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: 'not json' });
        }
        return;
      }
      await fulfillCloudflare(
        route,
        name === '9.113.0.203.zen.spamhaus.org' ? { Answer: [{ type: 1, data: '127.0.0.2' }] } : {},
      );
    });

    await page.goto('/dnsbl-checker');
    const input = page.getByPlaceholder(texts('dnsbl-checker')['placeholder-enter-ip-or-domain'], { exact: true });
    const check = page.getByRole('button', { name: texts('dnsbl-checker')['tag-check-all'], exact: true });
    const resolvedIp = labeledInput(page, page, texts('dnsbl-checker')['label-resolved-ip']);
    const rows = page.locator('.n-data-table-tbody tr');

    await input.fill('example.com');
    await check.click();
    await expect(resolvedIp).toHaveValue('203.0.113.9');
    await expect(rows).toHaveCount(39);
    expect(requests[0]).toEqual({ url: 'https://cloudflare-dns.com/dns-query?name=example.com', accept: 'application/dns-json' });
    expect(requests).toHaveLength(40);
    await expect(rows.filter({ hasText: 'zen.spamhaus.org' }).locator('td').nth(3)).toHaveText('127.0.0.2');

    resolveMode = 'empty';
    requests.length = 0;
    await input.fill('missing.example');
    await check.click();
    await expect(rows).toHaveCount(1);
    await expect(rows.locator('td')).toHaveText(['Error', '', '✅ Not Listed', 'Invalid domain or no A record found']);
    await expect(resolvedIp).toHaveValue('203.0.113.9');
    expect(requests).toEqual([
      { url: 'https://cloudflare-dns.com/dns-query?name=missing.example', accept: 'application/dns-json' },
    ]);

    resolveMode = 'invalidJson';
    requests.length = 0;
    await input.fill('bad-json.example');
    await check.click();
    await expect(rows).toHaveCount(1);
    await expect(rows.locator('td')).toHaveText(['Error', '', '✅ Not Listed', 'Invalid domain or no A record found']);
    await expect(resolvedIp).toHaveValue('203.0.113.9');
    expect(requests).toEqual([
      { url: 'https://cloudflare-dns.com/dns-query?name=bad-json.example', accept: 'application/dns-json' },
    ]);

    const showListed = formItem(page, texts('dnsbl-checker')['label-show-listed-only']).locator('.n-switch');
    await showListed.click();
    await expect(page.locator('.n-data-table')).toHaveCount(0);
    await showListed.click();
    await expect(rows).toHaveCount(1);
  });
});

test.describe('dns-query', () => {
  const t = texts('dns-query');

  function rdapFixture() {
    return {
      ldhName: 'EXAMPLE.COM',
      status: ['client delete prohibited', 'active'],
      events: [
        { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
        { eventAction: 'expiration', eventDate: '2027-08-13T04:00:00Z' },
        { eventAction: 'last changed', eventDate: '2026-01-01T00:00:00Z' },
      ],
      nameservers: [{ ldhName: 'NS1.EXAMPLE.COM.' }, { ldhName: 'NS2.EXAMPLE.COM.' }],
      secureDNS: { delegationSigned: true },
      entities: [
        {
          roles: ['registrar'],
          vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar']]],
        },
        {
          roles: ['registrant'],
          vcardArray: [
            'vcard',
            [['adr', { cc: 'BR' }, 'text', ['', '', 'Rua A', 'Recife', 'Pernambuco', '50000', 'BR']]],
          ],
        },
      ],
    };
  }

  test('queries all seven record types, groups records, shows WHOIS and copies the records', async ({ page }) => {
    const dnsQueries = new Map([
      ['A', [{ name: 'www.example.org.', type: 1, TTL: 300, data: '203.0.113.42' }, { name: 'www.example.org.', type: 1, TTL: 120, data: '203.0.113.43' }, { name: 'www.example.org.', type: 1, TTL: 300, data: '203.0.113.42' }]],
      ['AAAA', [{ name: 'www.example.org.', type: 28, TTL: 120, data: '2001:db8::42' }]],
      ['CNAME', [{ name: 'www.example.org.', type: 5, TTL: 60, data: 'target.example.org.' }]],
      ['MX', [{ name: 'www.example.org.', type: 15, TTL: 3600, data: '10 mail.example.org.' }]],
      ['TXT', [{ name: 'www.example.org.', type: 16, TTL: 600, data: '"v=spf1 -all"' }]],
      ['NS', [{ name: 'www.example.org.', type: 2, TTL: 86400, data: 'ns1.example.org.' }]],
      ['SOA', [{ name: 'www.example.org.', type: 6, TTL: 900, data: 'ns1.example.org. hostmaster.example.org. 1 3600 600 604800 300' }]],
    ]);
    const dnsRequests: { url: string; accept: string | undefined }[] = [];
    const rdapRequests: string[] = [];
    await page.route(/^https:\/\/cloudflare-dns\.com\/dns-query\?/, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      dnsRequests.push({ url: request.url(), accept: request.headers().accept });
      const type = url.searchParams.get('type') ?? '';
      expect(url.searchParams.get('name')).toBe('www.example.org');
      await fulfillCloudflare(route, { Status: 0, Answer: dnsQueries.get(type) ?? [] });
    });
    await page.route(/^https:\/\/rdap\.org\/domain\//, async (route) => {
      rdapRequests.push(route.request().url());
      await fulfillJson(route, rdapFixture(), 200, CORS);
    });
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.goto('/dns-query');
    const domainInput = labeledInput(page, page, t['label-domain-name']);
    await expect(domainInput).toHaveValue('example.com');
    await domainInput.fill('www.example.org');
    await page.getByRole('button', { name: 'Query DNS', exact: true }).click();

    await expect(page.getByRole('button', { name: t['tag-copy-results'], exact: true })).toBeVisible();
    expect(dnsRequests.map((request) => new URL(request.url).searchParams.get('type')).sort((a, b) => (a ?? '').localeCompare(b ?? ''))).toEqual(
      ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'SOA', 'TXT'],
    );
    expect(dnsRequests.map((request) => request.url).sort((a, b) => a.localeCompare(b))).toEqual(
      ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'SOA', 'TXT'].map(
        (type) => `https://cloudflare-dns.com/dns-query?name=www.example.org&type=${type}`,
      ),
    );
    expect(dnsRequests.every((request) => request.accept === 'application/dns-json')).toBe(true);
    expect(rdapRequests).toEqual(['https://rdap.org/domain/www.example.org']);

    const dnsTables = page.locator('.n-table').filter({ has: page.locator('thead') });
    await expect(dnsTables).toHaveCount(7);
    const groups: [string, [string, string, string][]][] = [
      ['A', [
        ['www.example.org.', '300s', '203.0.113.42'],
        ['www.example.org.', '120s', '203.0.113.43'],
      ]],
      ['AAAA', [['www.example.org.', '120s', '2001:db8::42']]],
      ['CNAME', [['www.example.org.', '60s', 'target.example.org.']]],
      ['MX', [['www.example.org.', '3600s', '10 mail.example.org.']]],
      ['TXT', [['www.example.org.', '600s', '"v=spf1 -all"']]],
      ['NS', [['www.example.org.', '86400s', 'ns1.example.org.']]],
      ['SOA', [['www.example.org.', '900s', 'ns1.example.org. hostmaster.example.org. 1 3600 600 604800 300']]],
    ];
    for (const [index, [type, records]] of groups.entries()) {
      const table = dnsTables.nth(index);
      await expect(table.locator('xpath=preceding-sibling::div[1]')).toHaveText(type);
      await expect(table.locator('thead th')).toHaveText([t['tag-name'], t['tag-ttl'], t['tag-data']]);
      const rows = table.locator('tbody tr');
      await expect(rows).toHaveCount(records.length);
      for (const [rowIndex, record] of records.entries()) {
        await expect(rows.nth(rowIndex).locator('td')).toHaveText(record);
      }
    }

    const whoisTable = page.locator('.n-table').filter({ hasNot: page.locator('thead') });
    await expect(whoisTable).toHaveCount(1);
    await expect(whoisTable.locator('tbody tr td')).toHaveText([
      t['tag-domain-name'], 'EXAMPLE.COM',
      t['tag-registrar'], 'Example Registrar',
      t['tag-registration-date'], '1995-08-14',
      t['tag-expiration-date'], '2027-08-13',
      t['tag-updated-date'], '2026-01-01',
      t['tag-registrant'], 'Pernambuco, BR',
      t['tag-name-servers'], 'NS1.EXAMPLE.COM, NS2.EXAMPLE.COM',
      t['tag-domain-status'], 'clientdeleteprohibitedactive',
      t['tag-dnssec'], 'signed',
    ]);
    await expect(page.getByText(t['tag-whois'], { exact: true })).toBeVisible();

    const formatted = [
      'A\twww.example.org.\t300s\t203.0.113.42',
      'A\twww.example.org.\t120s\t203.0.113.43',
      'AAAA\twww.example.org.\t120s\t2001:db8::42',
      'CNAME\twww.example.org.\t60s\ttarget.example.org.',
      'MX\twww.example.org.\t3600s\t10 mail.example.org.',
      'TXT\twww.example.org.\t600s\t"v=spf1 -all"',
      'NS\twww.example.org.\t86400s\tns1.example.org.',
      'SOA\twww.example.org.\t900s\tns1.example.org. hostmaster.example.org. 1 3600 600 604800 300',
    ].join('\n');
    await page.getByRole('button', { name: t['tag-copy-results'], exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(formatted);
    await expect(page.locator('.n-message').filter({ hasText: t['text-dns-records-copied-to-the-clipboard'] })).toBeVisible();
  });

  test('shows no records without WHOIS and validates the domain name', async ({ page }) => {
    const requests: string[] = [];
    await page.route(/^https:\/\/cloudflare-dns\.com\/dns-query\?/, async (route) => {
      requests.push(route.request().url());
      await fulfillCloudflare(route, { Status: 0 });
    });
    let rdapRequests = 0;
    await page.route(/^https:\/\/rdap\.org\/domain\//, async (route) => {
      rdapRequests += 1;
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/dns-query');
    const domainInput = labeledInput(page, page, t['label-domain-name']);
    const queryButton = page.getByRole('button', { name: 'Query DNS', exact: true });
    await expect(queryButton).toBeEnabled();

    await domainInput.fill('');
    await expect(queryButton).toBeDisabled();
    await expect(page.locator('.c-input-text.error .feedback')).toHaveText(t['message-please-enter-a-valid-domain-name']);

    await domainInput.fill('bad domain');
    await expect(page.locator('.c-input-text.error .feedback')).toHaveText(t['message-please-enter-a-valid-domain-name']);
    expect(requests).toEqual([]);

    await domainInput.fill('empty.example');
    await expect(page.locator('.c-input-text.error')).toHaveCount(0);
    await expect(queryButton).toBeEnabled();
    await queryButton.click();
    await expect(page.getByText(t['tag-no-records-found-for-this-domain'], { exact: true })).toBeVisible();
    await expect.poll(() => rdapRequests).toBe(1);
    await expect(page.getByText(t['tag-whois'], { exact: true })).toHaveCount(0);
    await expect(page.locator('.n-table')).toHaveCount(0);
    expect(requests.sort()).toEqual(
      ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA']
        .map((type) => `https://cloudflare-dns.com/dns-query?name=empty.example&type=${type}`)
        .sort(),
    );
  });

  test('shows a WHOIS table with only the fields the registry returned and unsigned DNSSEC', async ({ page }) => {
    await page.route(/^https:\/\/cloudflare-dns\.com\/dns-query\?/, async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('type') === 'A') {
        await fulfillCloudflare(route, {
          Status: 0,
          Answer: [{ name: 'minimal.example.', type: 1, TTL: 30, data: '198.51.100.7' }],
        });
      }
      else {
        await fulfillCloudflare(route, { Status: 0 });
      }
    });
    await page.route(/^https:\/\/rdap\.org\/domain\/minimal\.example$/, async (route) => {
      await fulfillJson(route, { ldhName: 'MINIMAL.EXAMPLE', secureDNS: { delegationSigned: false } }, 200, CORS);
    });

    await page.goto('/dns-query');
    await labeledInput(page, page, t['label-domain-name']).fill('minimal.example');
    await page.getByRole('button', { name: 'Query DNS', exact: true }).click();
    await expect(page.getByRole('button', { name: t['tag-copy-results'], exact: true })).toBeVisible();
    const whoisTable = page.locator('.n-table').filter({ hasNot: page.locator('thead') });
    await expect(whoisTable).toHaveCount(1);
    await expect(whoisTable.locator('tbody tr td')).toHaveText([
      t['tag-domain-name'], 'MINIMAL.EXAMPLE',
      t['tag-dnssec'], 'unsigned',
    ]);
    await expect(page.locator('.n-table').filter({ has: page.locator('thead') })).toHaveCount(1);
    await expect(page.locator('.n-table').filter({ has: page.locator('thead') }).locator('tbody tr td')).toHaveText([
      'minimal.example.', '30s', '198.51.100.7',
    ]);
  });
});

test.describe('ping', () => {
  const t = texts('ping');

  test('pings split, CIDR and host targets with the chosen count and timeout and renders every result row', async ({ page }) => {
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('ping');
      expect(request.method).toBe('POST');
      expect(request.contentType).toContain('application/json');
      const results: Record<string, unknown> = {
        'example.com': { target: 'example.com', ip: '203.0.113.10', reachable: true, ok: true, avg_rtt_ms: 12.5, packet_loss: 0 },
        '1.1.1.1': { target: '1.1.1.1', reachable: true, ok: true },
        '2001:db8::1': { target: '2001:db8::1', ip: '2001:db8::1', reachable: false, ok: true, avg_rtt_ms: null, packet_loss: null, error: 'Host unreachable' },
      };
      if (request.body.target === '10.0.0.1') {
        await fulfillJson(route, { error: { code: 'TIMEOUT' } }, 504);
        return;
      }
      await fulfillJson(route, results[request.body.target as string]);
    });

    await page.goto('/ping');
    const targetInput = page.locator('.c-input-text textarea');
    const pingAll = page.getByRole('button', { name: t['tag-ping-all'], exact: true });
    await expect(targetInput).toHaveAttribute('placeholder', t['placeholder-192-168-1-1-10-google-com-10-10-0-0-0-24']);
    await expect(page.locator('.c-input-text .label').first()).toHaveText(t['label-targets-ips-cidrs-hostnames-one-per-line-or-or']);
    await expect(pingAll).toBeDisabled();
    await expect(formItem(page, t['label-count']).locator('.n-input-number input')).toHaveValue('1');
    await expect(formItem(page, t['label-timeout-seconds']).locator('.n-input-number input')).toHaveValue('2');

    await setNumberInput(page, t['label-count'], '4');
    await setNumberInput(page, t['label-timeout-seconds'], '1');
    await targetInput.fill('example.com, 1.1.1.1\n2001:db8::1; 10.0.0.1');
    await expect(pingAll).toBeEnabled();
    await pingAll.click();

    await expect(page.locator('table thead th')).toHaveText([
      t['tag-target'],
      t['tag-ip'],
      t['tag-status'],
      t['tag-avg-rtt-ms'],
      t['tag-packet-loss'],
      t['tag-error'],
    ]);
    const rows = page.locator('table tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0).locator('td')).toHaveText(['example.com', '203.0.113.10', t['tag-reachable'], '12.5', '0', '-']);
    await expect(rows.nth(1).locator('td')).toHaveText(['1.1.1.1', '-', t['tag-reachable'], '-', '-', '-']);
    await expect(rows.nth(2).locator('td')).toHaveText(['2001:db8::1', '2001:db8::1', t['tag-unreachable'], '-', '-', 'Host unreachable']);
    await expect(rows.nth(3).locator('td')).toHaveText(['10.0.0.1', '-', t['tag-unreachable'], '-', '-', serverErrors.timeout]);
    await expect(page.locator('[role=status].sr-only')).toHaveText(t['announcement-errors']);
    expect(requests.map((request) => request.body)).toEqual([
      { target: 'example.com', timeout: 1, count: 4 },
      { target: '1.1.1.1', timeout: 1, count: 4 },
      { target: '2001:db8::1', timeout: 1, count: 4 },
      { target: '10.0.0.1', timeout: 1, count: 4 },
    ]);
  });

  test('expands CIDR ranges, refuses more than four targets and announces a fully reachable run', async ({ page }) => {
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('ping');
      await fulfillJson(route, {
        target: request.body.target,
        ip: request.body.target,
        reachable: true,
        ok: true,
        avg_rtt_ms: 1,
        packet_loss: 0,
      });
    });

    await page.goto('/ping');
    const targetInput = page.locator('.c-input-text textarea');
    const pingAll = page.getByRole('button', { name: t['tag-ping-all'], exact: true });

    await targetInput.fill('192.0.2.0/31');
    await pingAll.click();
    await expect(page.locator('table tbody tr')).toHaveCount(2);
    await expect(page.locator('table tbody tr td:first-child')).toHaveText(['192.0.2.0', '192.0.2.1']);
    await expect(page.locator('[role=status].sr-only')).toHaveText(t['announcement-complete']);

    requests.length = 0;
    await targetInput.fill('10.0.0.0/30; example.com');
    await pingAll.click();
    const rows = page.locator('table tbody tr');
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(0).locator('td')).toHaveText(['example.com', '-', t['tag-unreachable'], '-', '-', 'Enter no more than 4 IPs, CIDRs, or host names per run.']);
    await expect(rows.nth(1).locator('td:first-child')).toHaveText('10.0.0.0');
    await expect(rows.nth(2).locator('td:first-child')).toHaveText('10.0.0.1');
    await expect(rows.nth(3).locator('td:first-child')).toHaveText('10.0.0.2');
    await expect(rows.nth(4).locator('td:first-child')).toHaveText('10.0.0.3');
    await expect(page.locator('[role=status].sr-only')).toHaveText(t['announcement-errors']);
    expect(requests.map((request) => request.body)).toEqual([
      { target: '10.0.0.0', timeout: 2, count: 1 },
      { target: '10.0.0.1', timeout: 2, count: 1 },
      { target: '10.0.0.2', timeout: 2, count: 1 },
      { target: '10.0.0.3', timeout: 2, count: 1 },
    ]);

    requests.length = 0;
    await targetInput.fill('10.0.0.0/29');
    await pingAll.click();
    await expect(rows).toHaveCount(1);
    await expect(rows.locator('td')).toHaveText(['10.0.0.0/29', '-', t['tag-unreachable'], '-', '-', 'Enter no more than 4 IPs, CIDRs, or host names per run.']);
    expect(requests).toEqual([]);
  });
});

test.describe('tcp-udp-port-tester', () => {
  const t = texts('tcp-udp-port-tester');

  test('checks every allowed port with the exact server body and shows open, closed and timed out results', async ({ page }) => {
    const statuses: Record<number, 'open' | 'closed' | 'timeout'> = {
      22: 'closed',
      53: 'timeout',
    };
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('ports/check');
      expect(request.method).toBe('POST');
      const status = statuses[request.body.port] ?? 'open';
      await fulfillJson(route, {
        host: request.body.host,
        port: request.body.port,
        open: status === 'open',
        status,
      });
    });

    await page.goto('/tcp-udp-port-tester');
    await expect(page.locator('.n-alert').first()).toContainText(t['public-only']);
    const row = page.locator('[data-test-id=target-row]');
    const hostInput = row.getByPlaceholder(t['placeholder-target-ip'], { exact: true });
    const portInput = row.locator('.n-input-number input');
    const check = page.getByRole('button', { name: t['tag-check-port'], exact: true });
    const status = page.locator('[role=status].sr-only');
    await expect(hostInput).toHaveValue('example.com');
    await expect(portInput).toHaveValue('443');

    const allowedPorts = [21, 22, 25, 53, 80, 110, 143, 443, 465, 587, 993, 995, 8080, 8443];
    for (const port of allowedPorts) {
      await portInput.fill(String(port));
      await portInput.blur();
      await expect(portInput).toHaveValue(String(port));
      await check.click();
      const expectedStatus = statuses[port] ?? 'open';
      const label = t[`status-${expectedStatus}`];
      const result = page.locator('.n-card').filter({ has: page.locator('.n-card-header__main').getByText(t['title-result'], { exact: true }) });
      await expect(result.locator('.n-tag')).toHaveText(label);
      await expect(labeledInput(result, page, t['label-target'])).toHaveValue(`example.com:${port}`);
      await expect(status).toHaveText(`example.com:${port}: ${label}`);
    }
    expect(requests.map((request) => request.body)).toEqual(allowedPorts.map((port) => ({ host: 'example.com', port })));
    await expect(page.locator('.n-alert')).toHaveCount(1);

    await hostInput.fill('203.0.113.5');
    await portInput.fill('22');
    await portInput.blur();
    await check.click();
    const result = page.locator('.n-card').filter({ has: page.locator('.n-card-header__main').getByText(t['title-result'], { exact: true }) });
    await expect(result.locator('.n-tag')).toHaveText(t['status-closed']);
    await expect(labeledInput(result, page, t['label-target'])).toHaveValue('203.0.113.5:22');
    await expect(status).toHaveText('203.0.113.5:22: Closed');
    expect(requests[requests.length - 1]?.body).toEqual({ host: '203.0.113.5', port: 22 });
  });

  test('blocks ports outside the allowed list, disables an empty host and shows server errors', async ({ page }) => {
    let mode: 'blocked' | 'invalid-input' = 'blocked';
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('ports/check');
      if (mode === 'blocked') {
        await fulfillJson(route, { error: { code: 'SSRF_BLOCKED' } }, 400);
      }
      else {
        await fulfillJson(route, { error: { code: 'INVALID_INPUT' } }, 400);
      }
    });

    await page.goto('/tcp-udp-port-tester');
    const row = page.locator('[data-test-id=target-row]');
    const hostInput = row.getByPlaceholder(t['placeholder-target-ip'], { exact: true });
    const portInput = row.locator('.n-input-number input');
    const check = page.getByRole('button', { name: t['tag-check-port'], exact: true });
    const status = page.locator('[role=status].sr-only');

    const errorAlert = (text: string) => page.locator('.n-alert').filter({ hasText: text });

    await portInput.fill('81');
    await portInput.blur();
    await check.click();
    await expect(errorAlert(t['port-not-allowed'])).toHaveText(t['port-not-allowed']);
    await expect(page.locator('.n-alert')).toHaveCount(2);
    await expect(status).toHaveText(t['port-not-allowed']);
    await expect(page.locator('.n-card')).toHaveCount(0);
    expect(requests).toEqual([]);

    await portInput.fill('443');
    await portInput.blur();
    await check.click();
    await expect(errorAlert(serverErrors['blocked-address'])).toHaveText(serverErrors['blocked-address']);
    await expect(status).toHaveText(serverErrors['blocked-address']);

    mode = 'invalid-input';
    await check.click();
    await expect(errorAlert(serverErrors['invalid-input'])).toHaveText(serverErrors['invalid-input']);
    await expect(status).toHaveText(serverErrors['invalid-input']);
    expect(requests).toHaveLength(2);

    await hostInput.fill('');
    await expect(check).toBeDisabled();
  });
});

test.describe('url-redirection-checker', () => {
  const t = texts('url-redirection-checker');

  test('sends all default fields, shows summary and chain rows and opens headers and body details', async ({ page }) => {
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('redirects');
      expect(request.method).toBe('POST');
      expect(request.contentType).toContain('application/json');
      await fulfillJson(route, {
        input_url: 'http://example.com/',
        final_url: 'https://www.example.com/',
        hop_count: 2,
        warnings: [],
        https_fallback: false,
        chain: [
          {
            index: 0,
            url: 'http://example.com/',
            status_code: 301,
            duration_ms: 12,
            headers: { location: 'https://www.example.com/', 'content-type': 'text/html' },
            is_redirect: true,
            location: 'https://www.example.com/',
            body_preview: null,
            body_truncated: false,
          },
          {
            index: 1,
            url: 'https://www.example.com/',
            status_code: 200,
            duration_ms: 45,
            headers: { 'content-type': 'text/html' },
            is_redirect: false,
            location: null,
            body_preview: '<h1>Hello</h1>',
            body_truncated: true,
          },
        ],
      });
    });

    await page.goto('/url-redirection-checker');
    const urlInput = formItem(page, t['label-url']).locator('input');
    const methodSelect = formItem(page, t['label-method']).locator('.n-base-selection');
    const userAgent = formItem(page, t['label-user-agent']).locator('input');
    const maxHops = formItem(page, t['label-max-hops']).locator('.n-input-number input');
    const inspect = page.getByRole('button', { name: t['tag-inspect-redirect-chain'], exact: true });
    const switchControl = page.getByRole('switch');
    const status = page.locator('[role=status].sr-only');

    await expect(urlInput).toHaveValue('');
    await expect(inspect).toBeDisabled();
    await expect(methodSelect).toContainText(t['label-get']);
    await expect(userAgent).toHaveValue('Mozilla/5.0 (Copilot Redirect Checker)');
    await expect(maxHops).toHaveValue('10');
    await expect(switchControl).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByText(t['label-preview-bytes'], { exact: true })).toHaveCount(0);

    await urlInput.fill('http://example.com/');
    await expect(inspect).toBeEnabled();
    await inspect.click();
    await expect(status).toHaveText(t['announcement-complete']);
    expect(requests).toEqual([
      {
        path: 'redirects',
        method: 'POST',
        contentType: 'application/json',
        body: {
          url: 'http://example.com/',
          method: 'GET',
          user_agent: 'Mozilla/5.0 (Copilot Redirect Checker)',
          preview_bytes: 512,
          include_body: false,
          max_hops: 10,
        },
      },
    ]);
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect(page.locator('.n-alert')).toHaveCount(0);

    const summary = card(page, t['title-summary']);
    await expect(labeledInput(summary, page, t['label-input-url'])).toHaveValue('http://example.com/');
    await expect(labeledInput(summary, page, t['label-final-url'])).toHaveValue('https://www.example.com/');
    await expect(labeledInput(summary, page, t['label-hop-count'])).toHaveValue('2');

    const chain = card(page, t['title-redirect-chain']);
    await expect(chain.locator('table thead th')).toHaveText([
      t['tag-hop-number'],
      t['tag-url'],
      t['tag-status'],
      t['tag-duration'],
      t['tag-redirect'],
      t['tag-location'],
    ]);
    const mainRows = chain.locator('table tbody tr').filter({ has: page.locator('td:nth-child(6)') });
    const detailRows = chain.locator('table tbody tr').filter({ has: page.locator('details') });
    await expect(mainRows).toHaveCount(2);
    await expect(detailRows).toHaveCount(2);
    await expect(mainRows.nth(0).locator('td')).toHaveText([
      '0', 'http://example.com/', '301', '12 ms', t['label-yes'], 'https://www.example.com/',
    ]);
    await expect(mainRows.nth(1).locator('td')).toHaveText([
      '1', 'https://www.example.com/', '200', '45 ms', t['label-no'], '-',
    ]);

    await detailRows.nth(0).locator('summary').click();
    await expect(detailRows.nth(0).locator('summary')).toHaveText(t['tag-headers-body-preview']);
    const firstDetails = detailRows.nth(0);
    await expect(firstDetails.locator('details')).toHaveAttribute('open', '');
    await expect(firstDetails.locator('[data-test-id=area-content]')).toHaveCount(1);
    await expect
      .poll(async () => normalizeText(await firstDetails.locator('[data-test-id=area-content]').nth(0).innerText()))
      .toBe(JSON.stringify({ location: 'https://www.example.com/', 'content-type': 'text/html' }, null, 2));
    await expect(firstDetails.locator('[data-test-id=area-content]')).toHaveCount(1);
    await expect(firstDetails.getByText(t['tag-'], { exact: true })).toBeVisible();
    await expect(firstDetails.locator('.n-tag')).toHaveCount(0);

    await detailRows.nth(1).locator('summary').click();
    const secondDetails = detailRows.nth(1);
    await expect(secondDetails.locator('[data-test-id=area-content]')).toHaveCount(2);
    await expect
      .poll(async () => normalizeText(await secondDetails.locator('[data-test-id=area-content]').nth(0).innerText()))
      .toBe(JSON.stringify({ 'content-type': 'text/html' }, null, 2));
    await expect
      .poll(async () => normalizeText(await secondDetails.locator('[data-test-id=area-content]').nth(1).innerText()))
      .toBe('<h1>Hello</h1>');
    await expect(secondDetails.locator('.n-tag').filter({ hasText: t['tag-truncated'] })).toHaveText(t['tag-truncated']);
  });

  test('uses HEAD, custom user agent, max hops and body preview with warnings and https fallback', async ({ page }) => {
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('redirects');
      await fulfillJson(route, {
        input_url: request.body.url,
        final_url: 'https://next.example/',
        hop_count: 1,
        warnings: ['Hop header missing Location.'],
        https_fallback: true,
        chain: [
          {
            index: 0,
            url: request.body.url,
            status_code: 302,
            duration_ms: 7,
            headers: { 'x-test': '1' },
            is_redirect: true,
            location: 'https://next.example/',
            body_preview: 'preview-bytes',
            body_truncated: false,
          },
        ],
      });
    });

    await page.goto('/url-redirection-checker');
    const urlInput = formItem(page, t['label-url']).locator('input');
    const methodSelect = formItem(page, t['label-method']).locator('.n-base-selection');
    const userAgent = formItem(page, t['label-user-agent']).locator('input');
    const inspect = page.getByRole('button', { name: t['tag-inspect-redirect-chain'], exact: true });
    const switchControl = page.getByRole('switch');

    await urlInput.fill('https://start.example/path');
    await chooseNativeSelect(page, methodSelect, t['label-head']);
    await userAgent.fill('FixtureAgent/1.0');
    await setNumberInput(page, t['label-max-hops'], '3');
    await switchControl.click();
    await expect(switchControl).toHaveAttribute('aria-checked', 'true');
    const previewBytes = formItem(page, t['label-preview-bytes']).locator('.n-input-number input');
    await expect(previewBytes).toHaveValue('512');
    await previewBytes.fill('128');
    await previewBytes.press('Enter');
    await previewBytes.blur();
    await expect(previewBytes).toHaveValue('128');

    await inspect.click();
    await expect(page.locator('[role=status].sr-only')).toHaveText(t['announcement-complete']);
    expect(requests.map((request) => request.body)).toEqual([
      {
        url: 'https://start.example/path',
        method: 'HEAD',
        user_agent: 'FixtureAgent/1.0',
        preview_bytes: 128,
        include_body: true,
        max_hops: 3,
      },
    ]);

    const warning = page.locator('.n-alert');
    await expect(warning).toHaveCount(1);
    await expect(warning).toContainText(t['title-warnings']);
    await expect(warning).toContainText(t['warning-https-fallback']);
    await expect(warning).toContainText('Hop header missing Location.');

    const chain = card(page, t['title-redirect-chain']);
    const mainRows = chain.locator('table tbody tr').filter({ has: page.locator('td:nth-child(6)') });
    await expect(mainRows.locator('td')).toHaveText([
      '0', 'https://start.example/path', '302', '7 ms', t['label-yes'], 'https://next.example/',
    ]);
    const details = chain.locator('table tbody tr').filter({ has: page.locator('details') });
    await details.locator('summary').click();
    await expect(details.locator('[data-test-id=area-content]')).toHaveCount(2);
    await expect
      .poll(async () => normalizeText(await details.locator('[data-test-id=area-content]').nth(1).innerText()))
      .toBe('preview-bytes');
    await expect(details.locator('.n-tag')).toHaveCount(0);
  });

  test('explains invalid URLs and upstream redirect errors in the alert and live region', async ({ page }) => {
    let mode: 'invalid' | 'too-many' = 'invalid';
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('redirects');
      await fulfillJson(route, { error: { code: mode === 'invalid' ? 'INVALID_URL' : 'TOO_MANY_REDIRECTS' } }, 400);
    });

    await page.goto('/url-redirection-checker');
    const urlInput = formItem(page, t['label-url']).locator('input');
    const inspect = page.getByRole('button', { name: t['tag-inspect-redirect-chain'], exact: true });
    const status = page.locator('[role=status].sr-only');

    await urlInput.fill('not-a-url');
    await inspect.click();
    await expect(page.locator('.c-alert')).toHaveText(serverErrors['invalid-url']);
    await expect(status).toHaveText(serverErrors['invalid-url']);
    await expect(page.locator('.c-card')).toHaveCount(0);
    expect(requests.map((request) => request.body.url)).toEqual(['not-a-url']);

    mode = 'too-many';
    await urlInput.fill('https://loop.example/');
    await inspect.click();
    await expect(page.locator('.c-alert')).toHaveText(serverErrors['too-many-redirects']);
    await expect(status).toHaveText(serverErrors['too-many-redirects']);
    await expect(page.locator('.c-card')).toHaveCount(0);
    expect(requests.map((request) => request.body.url)).toEqual(['not-a-url', 'https://loop.example/']);

    const page2 = await page.context().newPage();
    await page2.route('**/api/v1/redirects', async (route) => {
      await route.abort();
    });
    await page2.goto('/url-redirection-checker');
    await page2.locator('.n-form-item').filter({ has: page2.locator('.n-form-item-label').getByText(t['label-url'], { exact: true }) }).locator('input').fill('https://offline.example/');
    await page2.getByRole('button', { name: t['tag-inspect-redirect-chain'], exact: true }).click();
    await expect(page2.locator('.c-alert')).toHaveText(serverErrors.network);
    await page2.close();
  });
});

test.describe('multi-link-downloader', () => {
  const t = texts('multi-link-downloader');

  test('posts trimmed links, downloads the sanitized filename with exact bytes and clears the form', async ({ page }) => {
    const payload = Buffer.from('PK\u0003\u0004fixture-zip-bytes');
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('downloads');
      expect(request.method).toBe('POST');
      expect(request.contentType).toContain('application/json');
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'application/zip',
          'content-disposition': "attachment; filename*=UTF-8''..%2Fevil%3Aname%3F.zip",
        },
        body: payload,
      });
    });

    await page.goto('/multi-link-downloader');
    const area = page.locator('.c-input-text textarea');
    const start = page.getByRole('button', { name: t['tag-start-download'], exact: true });
    const clear = page.getByRole('button', { name: t['tag-clear'], exact: true });
    const status = page.locator('[role=status].sr-only');
    await expect(area).toHaveAttribute('placeholder', t['placeholder-add-links-separated-by-new-lines']);
    await expect(start).toBeDisabled();
    await expect(clear).toBeEnabled();

    await area.fill('https://a.example/file.txt\n  https://b.example/img.png  \n\n');
    await expect(start).toBeEnabled();
    const [download] = await Promise.all([page.waitForEvent('download'), start.click()]);
    expect(download.suggestedFilename()).toBe('_evil_name_.zip');
    const path = await download.path();
    expect(path).toBeTruthy();
    expect(readFileSync(path as string)).toEqual(payload);
    await expect(status).toHaveText(t['announcement-started']);
    await expect(page.locator('[role=alert] .c-alert')).toHaveCount(0);
    expect(requests.map((request) => request.body)).toEqual([
      { urls: ['https://a.example/file.txt', 'https://b.example/img.png'] },
    ]);

    await clear.click();
    await expect(area).toHaveValue('');
    await expect(status).toHaveText('');
    await expect(start).toBeDisabled();
  });

  test('uses fallback filenames and plain or encoded content-disposition names', async ({ page }) => {
    const modes = [
      { headers: {}, single: true, filename: 'downloaded_file', body: 'single-body' },
      { headers: {}, single: false, filename: 'downloaded_files.zip', body: 'zip-body' },
      { headers: { 'content-disposition': 'attachment; filename="plain.txt"' }, single: true, filename: 'plain.txt', body: 'plain-body' },
      { headers: { 'content-disposition': "attachment; filename*=UTF-8''caf%C3%A9.txt" }, single: true, filename: 'café.txt', body: 'cafe-body' },
    ] as const;
    let call = 0;
    const requests = await interceptApi(page, async (_request, route) => {
      if (call >= modes.length) {
        throw new Error(`Unexpected download request ${call + 1}`);
      }
      const mode = modes[call];
      call += 1;
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/octet-stream', ...mode.headers },
        body: mode.body,
      });
    });

    await page.goto('/multi-link-downloader');
    const area = page.locator('.c-input-text textarea');
    const start = page.getByRole('button', { name: t['tag-start-download'], exact: true });
    for (const mode of modes) {
      await area.fill(mode.single ? 'https://example.test/one' : 'https://example.test/one\nhttps://example.test/two');
      const [download] = await Promise.all([page.waitForEvent('download'), start.click()]);
      expect(download.suggestedFilename()).toBe(mode.filename);
      const downloadPath = await download.path();
      expect(downloadPath).toBeTruthy();
      expect(readFileSync(downloadPath as string, 'utf8')).toBe(mode.body);
      await expect(page.locator('[role=status].sr-only')).toHaveText(t['announcement-started']);
    }
    expect(call).toBe(modes.length);
    expect(requests.map((request) => request.body.urls)).toEqual([
      ['https://example.test/one'],
      ['https://example.test/one', 'https://example.test/two'],
      ['https://example.test/one'],
      ['https://example.test/one'],
    ]);
  });

  test('shows download limit and network errors in the alert region and clears them with Clear', async ({ page }) => {
    let mode: 'limit' | 'abort' = 'limit';
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('downloads');
      if (mode === 'limit') {
        await fulfillJson(route, { error: { code: 'DOWNLOAD_LIMIT' } }, 413);
      }
      else {
        await route.abort();
      }
    });

    await page.goto('/multi-link-downloader');
    const area = page.locator('.c-input-text textarea');
    const start = page.getByRole('button', { name: t['tag-start-download'], exact: true });
    const clear = page.getByRole('button', { name: t['tag-clear'], exact: true });
    const alertRegion = page.locator('[role=alert]');
    await expect(alertRegion).toHaveAttribute('aria-live', 'assertive');

    await area.fill('https://example.test/too-big');
    await start.click();
    const alert = alertRegion.locator('.c-alert');
    await expect(alert).toHaveCount(1);
    await expect(alert).toHaveText(serverErrors['download-limit']);
    await expect(page.locator('[role=status].sr-only')).toHaveText('');
    expect(requests).toHaveLength(1);

    mode = 'abort';
    await start.click();
    await expect(alert).toHaveText(serverErrors.network);
    expect(requests).toHaveLength(2);

    await clear.click();
    await expect(alert).toHaveCount(0);
    await expect(area).toHaveValue('');
  });
});

test.describe('mic-tester', () => {
  const t = en['mic-tester'];
  const deniedMessage = t.service.text['microphone-access-denied-the-error-is-also-in-the-console'];

  test('reports microphone access denial and leaves the controls ready to try again', async ({ page }) => {
    await page.addInitScript(() => {
      class FakeAudioContext {
        close() {}
      }
      Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeAudioContext });
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')),
      });
    });
    await page.goto('/mic-tester');
    const start = page.getByRole('button', { name: t['start-button-text'], exact: true });
    const stop = page.getByRole('button', { name: t['stop-button-text'], exact: true });
    const bar = page.locator('#loudnessBar');
    await expect(start).toBeEnabled();
    await expect(stop).toBeDisabled();
    await expect(bar).toHaveAttribute('style', /width: 0%/);

    await start.click();
    await expect(page.locator('.n-message').filter({ hasText: deniedMessage })).toBeVisible();
    await expect(start).toBeEnabled();
    await expect(stop).toBeDisabled();
  });

  test('measures loudness while playing, stops the stream and audio context and resets the bar', async ({ page }) => {
    await page.addInitScript(() => {
      const counters = { requests: 0, stops: 0, closes: 0, contexts: 0, reads: 0 };
      (window as any).__micCounters = counters;
      const nativeRequestAnimationFrame = window.requestAnimationFrame.bind(window);
      const nativeCancelAnimationFrame = window.cancelAnimationFrame.bind(window);
      const micFrames = new Map<number, FrameRequestCallback>();
      const micRaf = {
        nextId: 1,
        queued: [] as number[],
        created: [] as number[],
        canceled: [] as number[],
      };
      (window as any).__micRaf = micRaf;
      let analyserRead = false;
      window.requestAnimationFrame = (callback: FrameRequestCallback) => {
        if (!analyserRead) {
          return nativeRequestAnimationFrame(callback);
        }
        analyserRead = false;
        const id = micRaf.nextId++;
        micRaf.created.push(id);
        micRaf.queued.push(id);
        micFrames.set(id, callback);
        return id;
      };
      window.cancelAnimationFrame = (id: number) => {
        if (micFrames.has(id)) {
          micFrames.delete(id);
          micRaf.canceled.push(id);
          const index = micRaf.queued.indexOf(id);
          if (index >= 0) {
            micRaf.queued.splice(index, 1);
          }
          return;
        }
        nativeCancelAnimationFrame(id);
      };
      (window as any).__flushMicRaf = () => {
        const callbacks = [...micFrames.values()];
        micFrames.clear();
        micRaf.queued.length = 0;
        for (const callback of callbacks) {
          callback(0);
        }
      };
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: async () => {
          counters.requests += 1;
          return { getTracks: () => [{ stop: () => { counters.stops += 1; } }] };
        },
      });
      class FakeAudioContext {
        destination = {};
        constructor() {
          counters.contexts += 1;
        }
        createMediaStreamSource() {
          return { connect: () => {} };
        }
        createDelay() {
          return { delayTime: { value: 0 }, connect: () => {} };
        }
        createAnalyser() {
          return {
            fftSize: 256,
            frequencyBinCount: 128,
            connect: () => {},
            getByteFrequencyData: (array: Uint8Array) => {
              counters.reads += 1;
              array.fill(60);
              analyserRead = true;
            },
          };
        }
        close() {
          counters.closes += 1;
        }
      }
      Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeAudioContext });
    });

    await page.goto('/mic-tester');
    const start = page.getByRole('button', { name: t['start-button-text'], exact: true });
    const stop = page.getByRole('button', { name: t['stop-button-text'], exact: true });
    const bar = page.locator('#loudnessBar');
    const state = () => page.evaluate(() => ({
      raf: {
        queued: [...(window as any).__micRaf.queued],
        created: [...(window as any).__micRaf.created],
        canceled: [...(window as any).__micRaf.canceled],
      },
      counters: { ...(window as any).__micCounters },
    }));
    await expect(bar).toHaveAttribute('style', /width: 0%/);
    await expect(stop).toBeDisabled();

    await start.click();
    await expect(stop).toBeEnabled();
    await expect(start).toBeDisabled();
    await expect
      .poll(async () => (await bar.getAttribute('style'))?.replace(/\s/g, ''))
      .toBe('width:60%;');
    expect(await state()).toEqual({
      raf: { queued: [1], created: [1], canceled: [] },
      counters: { requests: 1, stops: 0, closes: 0, contexts: 1, reads: 1 },
    });
    await page.evaluate(() => (window as any).__flushMicRaf());
    expect(await state()).toEqual({
      raf: { queued: [2], created: [1, 2], canceled: [] },
      counters: { requests: 1, stops: 0, closes: 0, contexts: 1, reads: 2 },
    });
    await expect
      .poll(async () => (await bar.getAttribute('style'))?.replace(/\s/g, ''))
      .toBe('width:60%;');

    await stop.click();
    await expect(start).toBeEnabled();
    await expect(stop).toBeDisabled();
    await expect(bar).toHaveAttribute('style', /width: 0%/);
    expect(await state()).toEqual({
      raf: { queued: [], created: [1, 2], canceled: [2] },
      counters: { requests: 1, stops: 1, closes: 1, contexts: 1, reads: 2 },
    });
    await page.evaluate(() => (window as any).__flushMicRaf());
    await expect(bar).toHaveAttribute('style', /width: 0%/);
    expect(await state()).toEqual({
      raf: { queued: [], created: [1, 2], canceled: [2] },
      counters: { requests: 1, stops: 1, closes: 1, contexts: 1, reads: 2 },
    });

    await start.click();
    await expect(stop).toBeEnabled();
    await expect
      .poll(async () => (await bar.getAttribute('style'))?.replace(/\s/g, ''))
      .toBe('width:60%;');
    expect(await state()).toEqual({
      raf: { queued: [3], created: [1, 2, 3], canceled: [2] },
      counters: { requests: 2, stops: 1, closes: 1, contexts: 2, reads: 3 },
    });
    await stop.click();
    expect(await state()).toEqual({
      raf: { queued: [], created: [1, 2, 3], canceled: [2, 3] },
      counters: { requests: 2, stops: 2, closes: 2, contexts: 2, reads: 3 },
    });
  });
});