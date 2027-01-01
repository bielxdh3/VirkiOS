import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

const visiblePane = (page: Page) => page.locator('.n-tab-pane:visible');

async function chooseCustomSelect(page: Page, select: Locator, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await select.click();
  const search = page.getByPlaceholder('Search...', { exact: true });
  await expect(search).toBeVisible();
  await search.fill(option);
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(select).toContainText(option);
}

async function chooseNativeSelect(page: Page, select: Locator, option: string) {
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const filterInput = select.locator('input.n-base-selection-input');
  if ((await filterInput.count()) > 0) {
    await filterInput.fill(option);
  }
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select).toContainText(option);
}

async function downloadFrom(page: Page, trigger: Locator) {
  const [download] = await Promise.all([page.waitForEvent('download'), trigger.click()]);
  const path = await download.path();
  if (!path) {
    throw new Error('The browser did not provide a download path');
  }
  return { filename: download.suggestedFilename(), bytes: readFileSync(path) };
}

test.describe('online-wiktionary', () => {
  const tool = texts('online-wiktionary');
  const languages = [
    ['label-english', 'en'],
    ['label-french', 'fr'],
    ['label-german', 'de'],
    ['label-spanish', 'es'],
    ['label-italian', 'it'],
    ['label-russian', 'ru'],
    ['label-chinese', 'zh'],
    ['label-japanese', 'ja'],
    ['label-arabic', 'ar'],
  ] as const;

  test('searches every language in an iframe with the exact encoded URL', async ({ page }) => {
    const requests: string[] = [];
    await page.route(/^https:\/\/[a-z]{2}\.wiktionary\.org\/.*/, async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        headers: { 'cross-origin-resource-policy': 'cross-origin' },
        body: '<h1>Wiktionary fixture</h1>',
      });
    });

    await page.goto('/online-wiktionary');
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.getByText(tool['tag-enter-a-word-and-select-a-language-to-load-wiktionary'], { exact: true })).toBeVisible();

    const query = page.getByPlaceholder(tool['placeholder-enter-a-word'], { exact: true });
    const search = page.getByRole('button', { name: tool['tag-search-on-wiktionary'], exact: true });
    await expect(search).toBeDisabled();

    await query.fill('  chat  ');
    await expect(search).toBeEnabled();

    const expectedUrls: string[] = [];
    for (const [labelKey, code] of languages) {
      await chooseNativeSelect(page, page.locator('.n-base-selection'), tool[labelKey]);
      const expectedUrl = `https://${code}.wiktionary.org/wiki/Special:Search?search=chat`;
      expectedUrls.push(expectedUrl);
      await expect(search).toBeEnabled();
      await search.click();
      await expect(page.locator('iframe')).toHaveAttribute('src', expectedUrl);
      await expect.poll(() => requests.includes(expectedUrl)).toBe(true);
      await expect.poll(() => requests[requests.length - 1]).toBe(expectedUrl);
    }
    expect(requests).toEqual(expectedUrls);

    await query.fill('two words & more');
    await search.click();
    const encoded = 'https://ar.wiktionary.org/wiki/Special:Search?search=two%20words%20%26%20more';
    await expect(page.locator('iframe')).toHaveAttribute('src', encoded);
    await expect.poll(() => requests[requests.length - 1]).toBe(encoded);
  });
});

test.describe('explainshell', () => {
  const tool = texts('explainshell');

  test('uses the default server, shows exact alerts and clears the iframe when the command changes', async ({ page }) => {
    const requests: string[] = [];
    await page.route('**/tools-filter.json', (route) => route.fulfill({ json: {} }));
    await page.route(/^https:\/\/explainshell\.com\/.*/, async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        headers: { 'cross-origin-resource-policy': 'cross-origin' },
        body: '<h1>explainshell fixture</h1>',
      });
    });

    await page.goto('/explainshell');
    await expect(page.getByText(tool['tag-enter-a-shell-command-to-explain'], { exact: true })).toBeVisible();
    const command = page.getByPlaceholder(tool['placeholder-shell-command-to-explain'], { exact: true });
    const explain = page.getByRole('button', { name: tool['tag-explain'], exact: true });
    await expect(explain).toBeDisabled();

    await command.fill(' echo   "hi there" ');
    await expect(explain).toBeEnabled();
    await explain.click();
    const expected = 'https://explainshell.com/explain?cmd=echo%20%20%20%22hi%20there%22';
    await expect(page.locator('iframe')).toHaveAttribute('src', expected);
    await expect.poll(() => requests).toEqual([expected]);

    await command.fill('echo changed');
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.getByText(tool['tag-enter-a-shell-command-to-explain'], { exact: true })).toBeVisible();
  });

  test('validates the custom URL and trimmed command before loading the exact iframe URL', async ({ page }) => {
    const requests: string[] = [];
    await page.route('**/tools-filter.json', (route) => route.fulfill({ json: {} }));
    await page.route(/^https:\/\/self\.test\/.*/, async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        headers: { 'cross-origin-resource-policy': 'cross-origin' },
        body: '<h1>self hosted fixture</h1>',
      });
    });

    await page.goto('/explainshell');
    await page.locator('details summary').click();
    const urlInput = page.getByLabel(tool['label-custom-explain-shell-url'], { exact: true });
    const command = page.getByPlaceholder(tool['placeholder-shell-command-to-explain'], { exact: true });
    const explain = page.getByRole('button', { name: tool['tag-explain'], exact: true });
    const alerts = page.locator('.c-alert');

    await command.fill('ls -la');
    await urlInput.fill('ftp://self.test');
    await expect(alerts).toContainText(tool['tag-invalid-url']);
    await expect(explain).toBeDisabled();

    await urlInput.fill('javascript:alert(1)');
    await expect(alerts).toContainText(tool['tag-invalid-url']);
    await expect(explain).toBeDisabled();

    await urlInput.fill('  https://self.test///  ');
    await expect(alerts).toHaveCount(0);
    await expect(explain).toBeEnabled();

    await command.fill('   ');
    await expect(alerts).toContainText(tool['tag-command-required']);
    await expect(explain).toBeDisabled();
    await expect(page.locator('iframe')).toHaveCount(0);

    await command.fill(' ls -la ');
    await expect(alerts).toHaveCount(0);
    await expect(explain).toBeEnabled();
    await explain.click();
    const expected = 'https://self.test/explain?cmd=ls%20-la';
    await expect(page.locator('iframe')).toHaveAttribute('src', expected);
    await expect.poll(() => requests).toEqual([expected]);
  });
});

test.describe('iana-whois-checker', () => {
  const tool = texts('iana-whois-checker');

  test('opens the IANA whois page for a non-empty domain and ignores blank input', async ({ page }) => {
    await page.context().route(/^https:\/\/www\.iana\.org\/.*/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: `<h1>WHOIS ${new URL(route.request().url()).searchParams.get('q')}</h1>`,
      });
    });

    await page.goto('/iana-whois-checker');
    const input = page.getByLabel(tool['label-domain-to-check'], { exact: true });
    const button = page.getByRole('button', { name: tool['tag-lookup-whois'], exact: true });
    await expect(input).toHaveValue('');

    await button.click();
    await page.waitForTimeout(300);
    expect(page.context().pages()).toHaveLength(1);

    await input.fill('   ');
    await button.click();
    await page.waitForTimeout(300);
    expect(page.context().pages()).toHaveLength(1);

    for (const domain of ['example.com', 'foo bar.example']) {
      await input.fill(domain);
      const [popup] = await Promise.all([page.waitForEvent('popup'), button.click()]);
      const expected = `https://www.iana.org/whois?q=${encodeURIComponent(domain)}`;
      await expect(popup).toHaveURL(expected);
      await popup.waitForLoadState('domcontentloaded');
      await expect(popup.locator('h1')).toHaveText(`WHOIS ${domain}`);
      await popup.close();
    }
  });
});

test.describe('ip-geo-location', () => {
  const tool = texts('ip-geo-location');
  const corsHeaders = {
    'access-control-allow-origin': '*',
    'cross-origin-resource-policy': 'cross-origin',
  };

  test('renders every returned field, the optional token query and the Open Street Map link', async ({ page }) => {
    const requests: string[] = [];
    await page.route(/^https?:\/\/ipinfo\.io\/.*/, async (route) => {
      requests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify({
          ip: '1.1.1.1',
          hostname: 'one.one.one.one',
          country: 'AU',
          region: 'Queensland',
          city: 'Brisbane',
          postal: '4000',
          loc: '-27.4766,153.0275',
          timezone: 'Australia/Brisbane',
          org: 'Cloudflare, Inc.',
        }),
      });
    });

    await page.goto('/ip-geo-location');
    await expect(page.getByText(tool['tag-click-on-button-above-to-get-latest-infos'], { exact: true })).toBeVisible();
    const ip = page.getByPlaceholder(tool['placeholder-enter-an-ipv4-6'], { exact: true });
    await expect(ip).toHaveValue('8.8.8.8');
    await ip.fill('1.1.1.1');
    await page.locator('details summary').filter({ hasText: tool['tag-optional-ipinfo-io-token'] }).click();
    await page.getByPlaceholder(tool['placeholder-optional-ipinfo-io-token'], { exact: true }).fill('tok123');
    await page.getByRole('button', { name: tool['tag-get-geo-location-infos'], exact: true }).click();

    await expect.poll(() => requests).toEqual(['http://ipinfo.io/1.1.1.1/json?token=tok123']);
    const items = page.locator('.c-key-value-list__item');
    await expect(items).toHaveCount(9);
    const shown = await items.evaluateAll((elements) =>
      elements.map((element) => ({
        key: element.querySelector('.c-key-value-list__key')?.textContent?.trim(),
        value: element.querySelector('.c-key-value-list__value')?.textContent?.trim(),
      })),
    );
    expect(shown).toEqual([
      { key: 'IP', value: '1.1.1.1' },
      { key: 'Host Name', value: 'one.one.one.one' },
      { key: 'Country Code', value: 'AU' },
      { key: 'Region/state Code', value: 'Queensland' },
      { key: 'City', value: 'Brisbane' },
      { key: 'Postal Code', value: '4000' },
      { key: 'Latitude/Longitude', value: '-27.4766,153.0275' },
      { key: 'Timezone', value: 'Australia/Brisbane' },
      { key: 'Organization Name', value: 'Cloudflare, Inc.' },
    ]);
    await expect(page.getByRole('link', { name: tool['tag-localize-on-open-street-map'], exact: true })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/?mlat=-27.4766&mlon=153.0275#map=18/-27.4766/153.0275',
    );
  });

  test('omits missing fields and the map link without a token, and shows errors', async ({ page }) => {
    const requests: string[] = [];
    await page.route(/^https?:\/\/ipinfo\.io\/.*/, async (route) => {
      requests.push(route.request().url());
      if (route.request().url().includes('/fail.test/')) {
        await route.abort();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify({ ip: '8.8.8.8', country: 'US', city: 'Mountain View' }),
      });
    });

    await page.goto('/ip-geo-location');
    await page.getByRole('button', { name: tool['tag-get-geo-location-infos'], exact: true }).click();
    await expect.poll(() => requests).toEqual(['http://ipinfo.io/8.8.8.8/json']);
    const items = page.locator('.c-key-value-list__item');
    await expect(items).toHaveCount(3);
    const shown = await items.evaluateAll((elements) =>
      elements.map((element) => ({
        key: element.querySelector('.c-key-value-list__key')?.textContent?.trim(),
        value: element.querySelector('.c-key-value-list__value')?.textContent?.trim(),
      })),
    );
    expect(shown).toEqual([
      { key: 'IP', value: '8.8.8.8' },
      { key: 'Country Code', value: 'US' },
      { key: 'City', value: 'Mountain View' },
    ]);
    await expect(page.getByRole('link', { name: tool['tag-localize-on-open-street-map'], exact: true })).toHaveCount(0);

    await page.getByPlaceholder(tool['placeholder-enter-an-ipv4-6'], { exact: true }).fill('fail.test');
    await page.getByRole('button', { name: tool['tag-get-geo-location-infos'], exact: true }).click();
    const alert = page.locator('.n-alert');
    await expect(alert).toContainText(tool['title-errors-occured']);
    await expect(alert).toContainText('Failed to fetch');
    await expect(page.locator('.c-key-value-list__item')).toHaveCount(0);
  });
});

test.describe('currency-converter', () => {
  const tool = texts('currency-converter');
  const changedCurrency = 'Euro [EUR/978 - 2digits] (also in:';

  test('converts with the configured mirror, changes amount and targets, and lists country/currency lookups', async ({ page }) => {
    const requests: string[] = [];
    await page.route('**/tools-settings.json', (route) =>
      route.fulfill({
        json: { 'currency-converter': { url: 'https://rates.test/api' } },
        headers: { 'access-control-allow-origin': '*' },
      }),
    );
    await page.route(/^https:\/\/rates\.test\/.*/, async (route) => {
      requests.push(route.request().url());
      const code = route.request().url().match(/currencies\/([a-z]+)\.json$/)?.[1];
      const rates = code === 'usd'
        ? { usd: { eur: 0.5, gbp: 0.75, jpy: 150 } }
        : { eur: { usd: 1.25, gbp: 0.8, jpy: 160 } };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' },
        body: JSON.stringify({ date: '2026-01-01', ...rates }),
      });
    });

    await page.goto('/currency-converter');
    await expect(page.locator('.n-date-picker--disabled')).toHaveCount(1);
    await expect(page.getByText(tool['mirror-date-not-supported'], { exact: true })).toBeVisible();
    await expect.poll(() => requests).toEqual(['https://rates.test/api/v1/currencies/eur.json']);

    const converted = page.locator('.n-dynamic-input input[readonly]');
    await expect(converted).toHaveCount(1);
    await expect(converted.first()).toHaveValue('1.25');
    await expect(page.locator('.c-select-input').nth(0)).toContainText('Euro');

    const amount = page.locator('.n-input-number input').first();
    await amount.fill('2');
    await amount.blur();
    await expect(converted.first()).toHaveValue('2.5');

    const targetSelects = page.locator('.n-dynamic-input .n-base-selection');
    await chooseNativeSelect(page, targetSelects.nth(0), 'British Pound');
    await expect(converted.first()).toHaveValue('1.6');

    const firstItem = page.locator('.n-dynamic-input-item').first();
    await firstItem.locator('.n-dynamic-input-item__action button').nth(1).click();
    await expect(page.locator('.n-dynamic-input-item')).toHaveCount(2);
    await chooseNativeSelect(page, targetSelects.nth(1), 'Japanese Yen');
    await expect(converted).toHaveCount(2);
    await expect(converted.nth(0)).toHaveValue('1.6');
    await expect(converted.nth(1)).toHaveValue('320');

    await chooseCustomSelect(page, page.locator('.c-select-input').nth(0), 'US Dollar');
    await expect.poll(() => requests[requests.length - 1]).toBe('https://rates.test/api/v1/currencies/usd.json');
    await expect(converted.nth(0)).toHaveValue('1.5');
    await expect(converted.nth(1)).toHaveValue('300');

    const card = (title: string) =>
      page.locator('.c-card').filter({ has: page.locator('.c-card-title').getByText(title, { exact: true }) });
    const countryCard = card(tool['title-country-to-currencies']);
    const countrySelect = page.locator('.c-select-input').nth(1);
    await expect(countryCard.locator('li').first()).toContainText(changedCurrency);
    await chooseCustomSelect(page, countrySelect, 'Japan');
    const countryCurrencies = countryCard.locator('li');
    await expect(countryCurrencies).toHaveCount(1);
    await expect(countryCurrencies.first()).toHaveText('Yen [JPY/392 - 0digits] (also in: Japan)');

    await chooseCustomSelect(page, countrySelect, 'Haiti');
    await expect(countryCurrencies).toHaveCount(2);
    await expect(countryCurrencies.nth(0)).toHaveText('Gourde [HTG/332 - 2digits] (also in: Haiti)');
    await expect(countryCurrencies.nth(1)).toContainText('US Dollar [USD/840 - 2digits] (also in:');
    await expect(countryCurrencies.nth(1)).toContainText('Haiti');

    const currencySelect = page.locator('.c-select-input').nth(2);
    const currencyCard = card(tool['title-currencies-to-countries']);
    await expect(currencyCard.locator('p').first()).toHaveText('Euro [EUR/978 - 2digits]');
    const euroCountries = await currencyCard.locator('li').allInnerTexts();
    expect(euroCountries).toContain('France');
    expect(euroCountries).toContain('Germany');

    await chooseCustomSelect(page, currencySelect, 'Japanese Yen');
    await expect(currencyCard.locator('p').first()).toHaveText('Yen [JPY/392 - 0digits]');
    await expect(currencyCard.locator('li')).toHaveCount(1);
    await expect(currencyCard.locator('li').first()).toHaveText('Japan');

    await chooseCustomSelect(page, currencySelect, 'US Dollar');
    await expect(currencyCard.locator('p').first()).toHaveText('US Dollar [USD/840 - 2digits]');
    const dollarCountries = await currencyCard.locator('li').allInnerTexts();
    expect(dollarCountries).toContain('Haiti');
    expect(dollarCountries).toContain('United States of America (The)');
  });

  test('uses dated jsDelivr releases by default and refetches when the date changes', async ({ page }) => {
    const requests: string[] = [];
    await page.route(
      /^https:\/\/cdn\.jsdelivr\.net\/npm\/@fawazahmed0\/currency-api@\d{4}-\d{2}-\d{2}\/v1\/currencies\/eur\.json$/,
      async (route) => {
        requests.push(route.request().url());
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' },
          body: JSON.stringify({ date: 'fixture', eur: { usd: 1.1 } }),
        });
      },
    );

    await page.goto('/currency-converter');
    await expect(page.locator('.n-date-picker--disabled')).toHaveCount(0);
    await expect.poll(() => requests.length).toBe(1);
    expect(requests[0]).toMatch(
      /^https:\/\/cdn\.jsdelivr\.net\/npm\/@fawazahmed0\/currency-api@\d{4}-\d{2}-\d{2}\/v1\/currencies\/eur\.json$/,
    );
    const converted = page.locator('.n-dynamic-input input[readonly]').first();
    await expect(converted).toHaveValue('1.1');

    const date = page.locator('.n-date-picker input');
    await date.fill('2025-06-15');
    await date.press('Enter');
    await date.blur();
    const expected = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@2025-06-15/v1/currencies/eur.json';
    await expect.poll(() => requests[requests.length - 1]).toBe(expected);
    await expect(converted).toHaveValue('1.1');
  });
});

test.describe('html-to-pdf', () => {
  const tool = texts('html-to-pdf');
  const pdfFixture = Buffer.from('%PDF-1.4\nlane-c fixture\n%%EOF');
  const corsHeaders = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'cross-origin-resource-policy': 'cross-origin',
  };
  const defaultOptions = {
    format: 'A4',
    landscape: false,
    printBackground: true,
    onePage: false,
    language: 'en-US',
    autoHideCookies: true,
    margin: { top: 20, bottom: 20, left: 15, right: 15 },
  };

  const generateButton = (page: Page, name: string) =>
    visiblePane(page).getByRole('button', { name, exact: true });

  async function setSwitch(page: Page, label: string, checked: boolean) {
    const toggle = formItem(page, label).getByRole('switch');
    if ((await toggle.getAttribute('aria-checked')) !== String(checked)) {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute('aria-checked', String(checked));
  }

  test('posts URL and HTML payloads, downloads named files and shows invalid URL and network errors', async ({ page }) => {
    const requests: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    await page.route('**/tools-filter.json', (route) => route.fulfill({ json: {} }));
    await page.route(/\/pdf\/(url|html)$/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
      const url = request.url();
      const body = JSON.parse(request.postData() ?? '{}');
      requests.push({ url, headers: request.headers(), body });
      if (body.url === 'https://down.test/') {
        await route.abort();
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/pdf', headers: corsHeaders, body: pdfFixture });
    });

    await page.goto('/html-to-pdf');
    const urlInput = formItem(page, tool['label-url']).locator('input');
    const query = '?x=1&y=2';
    await urlInput.fill(`https://example.com/docs/page${query}`);
    const urlDownload = await downloadFrom(page, generateButton(page, tool['tag-generate-pdf']));
    const expectedFilename = `example.com-docs-page-${Buffer.from(query).toString('base64')}.pdf`;
    expect(urlDownload.filename).toBe(expectedFilename);
    expect(urlDownload.bytes.equals(pdfFixture)).toBe(true);

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      url: 'http://localhost:3000/pdf/url',
      headers: { 'content-type': 'application/json' },
      body: { url: `https://example.com/docs/page${query}`, options: defaultOptions },
    });
    expect(requests[0]!.headers.authorization).toBeUndefined();

    await page.locator('details summary').first().click();
    await formItem(page, tool['label-html-to-pdf-service-url']).locator('input').fill('http://pdf.test:3210');
    await formItem(page, tool['label-basic-authentication']).locator('input').fill('alice:secret');
    const authorization = `Basic ${Buffer.from('alice:secret').toString('base64')}`;
    await expect.poll(() =>
      formItem(page, tool['label-html-to-pdf-service-url']).locator('input').inputValue(),
    ).toBe('http://pdf.test:3210');

    await urlInput.fill('https://example.com/');
    const configuredDownload = await downloadFrom(page, generateButton(page, tool['tag-generate-pdf']));
    expect(configuredDownload.filename).toBe('example.com.pdf');
    expect(configuredDownload.bytes.equals(pdfFixture)).toBe(true);
    expect(requests[1]).toMatchObject({
      url: 'http://pdf.test:3210/pdf/url',
      headers: { 'content-type': 'application/json', authorization },
      body: { url: 'https://example.com/', options: defaultOptions },
    });

    await page.locator('.n-tabs-tab').getByText(tool['tab-html-pdf'], { exact: true }).click();
    await formItem(page, tool['label-html-content']).locator('textarea').fill('<h1>Hello</h1>');
    const htmlDownload = await downloadFrom(page, generateButton(page, tool['tag-generate-pdf']));
    expect(htmlDownload.filename).toBe('printed.pdf');
    expect(htmlDownload.bytes.equals(pdfFixture)).toBe(true);
    expect(requests[2]).toMatchObject({
      url: 'http://pdf.test:3210/pdf/html',
      headers: { 'content-type': 'application/json', authorization },
      body: { html: '<h1>Hello</h1>', options: defaultOptions },
    });

    await page.locator('.n-tabs-tab').getByText(tool['tab-url-pdf'], { exact: true }).click();
    await urlInput.fill('not-a-url');
    await generateButton(page, tool['tag-generate-pdf']).click();
    await expect(page.locator('.c-alert')).toContainText('Error: Invalid URL: not-a-url');

    const beforeDown = requests.length;
    await urlInput.fill('https://down.test/');
    await generateButton(page, tool['tag-generate-pdf']).click();
    await expect(page.locator('.c-alert')).toContainText('Failed to fetch');
    expect(requests.length).toBe(beforeDown + 1);
  });

  test('applies and persists every custom PDF option and sends every format', async ({ page }) => {
    const requests: Array<Record<string, any>> = [];
    await page.route('**/tools-filter.json', (route) => route.fulfill({ json: {} }));
    await page.route(/\/pdf\/(url|html)$/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
      requests.push(JSON.parse(request.postData() ?? '{}'));
      await route.fulfill({ status: 200, contentType: 'application/pdf', headers: corsHeaders, body: pdfFixture });
    });

    await page.goto('/html-to-pdf');
    await page.locator('.n-tabs-tab').getByText(tool['tab-custom-pdf-options'], { exact: true }).click();
    const formatSelect = formItem(page, tool['label-format']).locator('.n-base-selection');
    await formItem(page, tool['label-language']).locator('input').fill('fr-FR');
    await setSwitch(page, tool['label-landscape'], true);
    await setSwitch(page, tool['label-one-long-page'], true);
    await setSwitch(page, tool['label-auto-hide-cookie-banners'], false);
    await setSwitch(page, tool['label-print-background'], false);
    for (const [label, value] of [
      [tool['label-top-mm'], '10'],
      [tool['label-bottom-mm'], '12'],
      [tool['label-left-mm'], '5'],
      [tool['label-right-mm'], '7'],
    ] as const) {
      const input = formItem(page, label).locator('.n-input-number input');
      await input.fill(value);
      await input.blur();
      await expect(input).toHaveValue(value);
    }

    const formats = ['A2', 'A3', 'A4', 'A5', 'Letter', 'Legal'] as const;
    for (const format of formats) {
      await chooseNativeSelect(page, formatSelect, format);
      await page.locator('.n-tabs-tab').getByText(tool['tab-url-pdf'], { exact: true }).click();
      await formItem(page, tool['label-url']).locator('input').fill('https://example.com/format');
      const download = await downloadFrom(page, generateButton(page, tool['tag-generate-pdf']));
      expect(download.filename).toBe('example.com-format.pdf');
      expect(requests[requests.length - 1]).toEqual({
        url: 'https://example.com/format',
        options: {
          format,
          landscape: true,
          printBackground: false,
          onePage: true,
          language: 'fr-FR',
          autoHideCookies: false,
          margin: { top: 10, bottom: 12, left: 5, right: 7 },
        },
      });
      if (format !== formats[formats.length - 1]) {
        await page.locator('.n-tabs-tab').getByText(tool['tab-custom-pdf-options'], { exact: true }).click();
      }
    }
    expect(requests).toHaveLength(formats.length);

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('html-to-pdf:opts') ?? 'null'));
    expect(stored).toEqual({
      format: 'Legal',
      landscape: true,
      printBackground: false,
      onePage: true,
      language: 'fr-FR',
      autoHideCookies: false,
      margin: { top: 10, bottom: 12, left: 5, right: 7 },
    });
  });

  test('batch mode downloads each success with its URL filename and reports per-row failures', async ({ page }) => {
    const requests: Array<{ url: string; headers: Record<string, string> }> = [];
    await page.route('**/tools-filter.json', (route) => route.fulfill({ json: {} }));
    await page.route(/\/pdf\/(url|html)$/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
      const body = JSON.parse(request.postData() ?? '{}');
      requests.push({ url: body.url, headers: request.headers() });
      if (body.url === 'https://bad.test/b') {
        await route.abort();
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/pdf', headers: corsHeaders, body: pdfFixture });
    });

    await page.goto('/html-to-pdf');
    await page.locator('details summary').first().click();
    await formItem(page, tool['label-basic-authentication']).locator('input').fill('alice:secret');
    const authorization = `Basic ${Buffer.from('alice:secret').toString('base64')}`;
    await page.locator('.n-tabs-tab').getByText(tool['tab-batch-url-pdf'], { exact: true }).click();
    await formItem(page, tool['label-urls-one-per-line']).locator('textarea').fill('https://ok.test/a\n\nhttps://bad.test/b\n');
    await generateButton(page, tool['tag-generate-pdfs']).click();

    const results = page.locator('.n-card').filter({ hasText: tool['title-results'] });
    await expect(results).toBeVisible();
    await expect(page.getByText('2 / 2 processed', { exact: true })).toBeVisible();
    expect(requests.map((request) => request.url)).toEqual(['https://ok.test/a', 'https://bad.test/b']);
    for (const request of requests) {
      expect(request.headers['content-type']).toBe('application/json');
      expect(request.headers.authorization).toBe(authorization);
    }
    const rows = results.locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td').first()).toContainText('https://ok.test/a');
    await expect(rows.nth(1).locator('td').first()).toContainText('https://bad.test/b');
    await expect(rows.nth(1).getByRole('button', { name: tool['tag-failed'], exact: true })).toBeDisabled();
    await expect(rows.nth(1)).toContainText('Failed to fetch');

    const download = await downloadFrom(page, rows.nth(0).getByRole('button', { name: tool['tag-download-pdf'], exact: true }));
    expect(download.filename).toBe('ok.test-a.pdf');
    expect(download.bytes.equals(pdfFixture)).toBe(true);
  });
});