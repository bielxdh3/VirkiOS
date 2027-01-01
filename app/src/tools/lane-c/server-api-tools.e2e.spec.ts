import { readFileSync } from 'node:fs';
import { type Locator, type Page, type Route, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8')).tools as Record<string, any>;
const texts = (tool: string) => en[tool].texts;
const serverErrors = en['server-api'].errors;

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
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

function field(scope: Page | Locator, page: Page, label: string) {
  return scope.locator('.c-input-text').filter({
    has: page.locator('.label').getByText(label, { exact: true }),
  });
}

function labeledInput(scope: Page | Locator, page: Page, label: string) {
  // A completed result card inside the same pane repeats labels such as Port/URL as read-only copy fields;
  // the form field always comes first in the pane.
  return field(scope, page, label).locator('input').first();
}

function resultCard(page: Page, title: string) {
  return page
    .locator('.n-card')
    .filter({ has: page.locator('.n-card-header__main').getByText(title, { exact: true }) })
    .first();
}

async function openHttpsTab(page: Page, index: number, buttonLabel: string) {
  const trigger = page.locator('.tab-trigger').nth(index);
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.n-tab-pane:visible')).toHaveCount(1);
  const pane = page.locator('.n-tab-pane:visible');
  await expect(pane.getByRole('button', { name: buttonLabel, exact: true })).toBeVisible();
  return pane;
}

test.describe('https-tester', () => {
  const t = texts('https-tester');

  test('checks certificates with every formatted field and reports failures and server errors', async ({ page }) => {
    let mode: 'ok' | 'failed' | 'error' = 'ok';
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('https/certificate');
      expect(request.method).toBe('POST');
      expect(request.contentType).toContain('application/json');
      if (mode === 'ok') {
        await fulfillJson(route, {
          ok: true,
          hostname: 'example.com',
          port: 443,
          not_before: '2030-01-02T03:04:05Z',
          not_after: '2031-02-03T04:05:06Z',
          days_until_expiry: 365,
          subject: { CN: 'example.com', O: 'Example Org' },
          issuer: { CN: 'Example CA' },
          san: [
            { type: 2, value: 'example.com' },
            { type: 2, value: 'www.example.com' },
          ],
        });
      }
      else if (mode === 'failed') {
        await fulfillJson(route, {
          ok: false,
          hostname: 'expired.example',
          port: 8443,
          not_before: null,
          not_after: null,
          days_until_expiry: null,
          subject: null,
          issuer: null,
          san: null,
          error: 'Certificate has expired',
        });
      }
      else {
        await fulfillJson(route, { error: { code: 'INVALID_INPUT' } }, 400);
      }
    });

    await page.goto('/https-tester');
    await expect(page.locator('.tab-trigger')).toHaveCount(3);
    await expect(page.locator('.tab-trigger').nth(0)).toContainText(t['tab-certificate']);
    await expect(page.locator('.tab-trigger').nth(1)).toContainText(t['tab-hsts']);
    await expect(page.locator('.tab-trigger').nth(2)).toContainText(t['tab-http-https-redirect']);
    for (const [index, pressed] of ['true', 'false', 'false'].entries()) {
      await expect(page.locator('.tab-trigger').nth(index)).toHaveAttribute('aria-pressed', pressed);
    }

    const pane = page.locator('.n-tab-pane:visible');
    const host = labeledInput(pane, page, t['label-host']);
    const port = labeledInput(pane, page, t['label-port']);
    const check = page.getByRole('button', { name: t['tag-check-certificate'], exact: true });
    const status = page.locator('[role=status].sr-only');
    await expect(host).toHaveValue('');
    await expect(port).toHaveValue('443');

    await host.fill('example.com');
    await check.click();
    await expect(status).toHaveText(t['announcement-certificate-ok']);
    expect(requests).toEqual([{ path: 'https/certificate', method: 'POST', contentType: 'application/json', body: { host: 'example.com', port: '443' } }]);
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect(page.locator('.n-card .n-alert')).toHaveCount(0);

    const result = resultCard(page, t['title-result']);
    await expect(result.locator('.n-tag')).toHaveText(t['label-status-ok']);
    await expect(labeledInput(result, page, t['label-hostname'])).toHaveValue('example.com');
    await expect(labeledInput(result, page, t['label-port'])).toHaveValue('443');
    await expect(labeledInput(result, page, t['label-not-before'])).toHaveValue('2030-01-02T03:04:05.000Z');
    await expect(labeledInput(result, page, t['label-not-after'])).toHaveValue('2031-02-03T04:05:06.000Z');
    await expect(labeledInput(result, page, t['label-days-until-expiry'])).toHaveValue('365');
    expect(JSON.parse(await labeledInput(result, page, t['label-subject']).inputValue())).toEqual({ CN: 'example.com', O: 'Example Org' });
    expect(JSON.parse(await labeledInput(result, page, t['label-issuer']).inputValue())).toEqual({ CN: 'Example CA' });
    const sanInputs = field(result, page, t['label-sub-alt-name']).locator('input');
    await expect(sanInputs).toHaveCount(2);
    expect(JSON.parse(await sanInputs.nth(0).inputValue())).toEqual({ type: 2, value: 'example.com' });
    expect(JSON.parse(await sanInputs.nth(1).inputValue())).toEqual({ type: 2, value: 'www.example.com' });

    mode = 'failed';
    await host.fill('expired.example');
    await port.fill('8443');
    await check.click();
    await expect(status).toHaveText('Certificate has expired');
    expect(requests[1]).toEqual({ path: 'https/certificate', method: 'POST', contentType: 'application/json', body: { host: 'expired.example', port: '8443' } });
    await expect(result.locator('.n-tag')).toHaveText(t['label-status-failed']);
    await expect(labeledInput(result, page, t['label-hostname'])).toHaveValue('expired.example');
    await expect(labeledInput(result, page, t['label-port'])).toHaveValue('8443');
    await expect(labeledInput(result, page, t['label-not-before'])).toHaveValue('');
    await expect(labeledInput(result, page, t['label-not-after'])).toHaveValue('');
    await expect(labeledInput(result, page, t['label-days-until-expiry'])).toHaveValue('null');
    await expect(labeledInput(result, page, t['label-subject'])).toHaveValue('null');
    await expect(labeledInput(result, page, t['label-issuer'])).toHaveValue('null');
    await expect(field(result, page, t['label-sub-alt-name'])).toHaveCount(0);
    await expect(result.locator('.n-alert')).toHaveText('Certificate has expired');

    mode = 'error';
    await check.click();
    await expect(page.locator('.c-alert')).toHaveText(serverErrors['invalid-input']);
    await expect(status).toHaveText(serverErrors['invalid-input']);
    await expect(page.locator('.n-card')).toHaveCount(0);
    expect(requests[2]?.body).toEqual({ host: 'expired.example', port: '8443' });
  });

  test('checks HSTS active, revoked, absent and failed results in every format', async ({ page }) => {
    let mode: 'active' | 'revoked' | 'absent' | 'failed' = 'active';
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('https/hsts');
      expect(request.method).toBe('POST');
      expect(request.contentType).toContain('application/json');
      if (mode === 'active') {
        await fulfillJson(route, {
          ok: true,
          url: request.body.url,
          hsts_present: true,
          hsts_active: true,
          max_age: 31536000,
          include_subdomains: true,
          preload: true,
          raw_header: 'max-age=31536000; includeSubDomains; preload',
        });
      }
      else if (mode === 'revoked') {
        await fulfillJson(route, {
          ok: true,
          url: request.body.url,
          hsts_present: true,
          hsts_active: false,
          max_age: 0,
          include_subdomains: false,
          preload: false,
          raw_header: 'max-age=0',
        });
      }
      else if (mode === 'absent') {
        await fulfillJson(route, {
          ok: true,
          url: request.body.url,
          hsts_present: false,
          hsts_active: false,
          max_age: null,
          include_subdomains: false,
          preload: false,
          raw_header: null,
        });
      }
      else {
        await fulfillJson(route, {
          ok: false,
          url: request.body.url,
          hsts_present: false,
          hsts_active: false,
          max_age: null,
          include_subdomains: false,
          preload: false,
          raw_header: null,
          error: 'TLS handshake failed',
        });
      }
    });

    await page.goto('/https-tester');
    const pane = await openHttpsTab(page, 1, t['tag-check-hsts']);
    const url = labeledInput(pane, page, t['label-url']);
    const check = page.getByRole('button', { name: t['tag-check-hsts'], exact: true });
    const status = page.locator('[role=status].sr-only');

    await url.fill('https://active.example/');
    await check.click();
    await expect(status).toHaveText(t['label-hsts-active']);
    expect(requests[0]?.body).toEqual({ url: 'https://active.example/' });
    const result = resultCard(page, t['title-result']);
    await expect(result.locator('.n-tag')).toHaveText(t['label-status-ok']);
    await expect(labeledInput(result, page, t['label-url'])).toHaveValue('https://active.example/');
    await expect(labeledInput(result, page, t['label-hsts-present'])).toHaveValue(t['label-hsts-active']);
    await expect(labeledInput(result, page, t['label-max-age'])).toHaveValue('31536000');
    await expect(labeledInput(result, page, t['label-inc-subdomains'])).toHaveValue(t['label-yes']);
    await expect(labeledInput(result, page, t['label-preload'])).toHaveValue(t['label-yes']);
    await expect(labeledInput(result, page, t['label-raw-header'])).toHaveValue('max-age=31536000; includeSubDomains; preload');
    await expect(result.locator('.n-alert')).toHaveCount(0);

    mode = 'revoked';
    await check.click();
    await expect(status).toHaveText(t['label-hsts-revoked']);
    await expect(labeledInput(result, page, t['label-hsts-present'])).toHaveValue(t['label-hsts-revoked']);
    await expect(field(result, page, t['label-max-age'])).toHaveCount(0);
    await expect(labeledInput(result, page, t['label-inc-subdomains'])).toHaveValue(t['label-no']);
    await expect(labeledInput(result, page, t['label-preload'])).toHaveValue(t['label-no']);
    await expect(labeledInput(result, page, t['label-raw-header'])).toHaveValue('max-age=0');
    await expect(result.locator('.n-alert')).toHaveCount(0);

    mode = 'absent';
    await url.fill('https://absent.example/');
    await check.click();
    await expect(status).toHaveText(t['label-hsts-absent']);
    expect(requests[2]?.body).toEqual({ url: 'https://absent.example/' });
    await expect(result.locator('.n-tag')).toHaveText(t['label-status-ok']);
    await expect(labeledInput(result, page, t['label-url'])).toHaveValue('https://absent.example/');
    await expect(labeledInput(result, page, t['label-hsts-present'])).toHaveValue(t['label-hsts-absent']);
    await expect(field(result, page, t['label-max-age'])).toHaveCount(0);
    await expect(labeledInput(result, page, t['label-inc-subdomains'])).toHaveValue(t['label-no']);
    await expect(labeledInput(result, page, t['label-preload'])).toHaveValue(t['label-no']);
    await expect(field(result, page, t['label-raw-header'])).toHaveCount(0);

    mode = 'failed';
    await check.click();
    await expect(status).toHaveText('TLS handshake failed');
    await expect(result.locator('.n-tag')).toHaveText(t['label-status-failed']);
    await expect(result.locator('.n-alert')).toHaveText('TLS handshake failed');
  });

  test('checks redirects with detected, absent, fallback and failed results and shows the full chain', async ({ page }) => {
    const chain = [
      { status_code: 301, url: 'http://example.com/', headers: { location: 'https://www.example.com/' } },
      { status_code: 302, url: 'https://www.example.com/', headers: { location: 'https://final.example/' } },
    ];
    let mode: 'detected' | 'none' | 'fallback' | 'failed' = 'detected';
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('https/redirect');
      expect(request.method).toBe('POST');
      expect(request.contentType).toContain('application/json');
      if (mode === 'detected') {
        await fulfillJson(route, {
          ok: true,
          http_url: 'http://example.com/',
          redirected: true,
          https_fallback: false,
          final_url: 'https://final.example/',
          status_code: 301,
          redirect_chain: chain,
        });
      }
      else if (mode === 'none') {
        await fulfillJson(route, {
          ok: true,
          http_url: 'http://plain.example/',
          redirected: false,
          https_fallback: false,
          final_url: 'http://plain.example/',
          status_code: 200,
          redirect_chain: null,
        });
      }
      else if (mode === 'fallback') {
        await fulfillJson(route, {
          ok: true,
          http_url: 'http://timeout.example/',
          redirected: false,
          https_fallback: true,
          final_url: 'https://timeout.example/',
          status_code: 200,
          redirect_chain: [],
        });
      }
      else {
        await fulfillJson(route, {
          ok: false,
          http_url: 'http://down.example/',
          redirected: false,
          https_fallback: false,
          final_url: null,
          status_code: 503,
          redirect_chain: null,
          error: 'Connection refused',
        });
      }
    });

    await page.goto('/https-tester');
    const pane = await openHttpsTab(page, 2, t['tag-check-redirect']);
    const domain = labeledInput(pane, page, t['label-domain']);
    const check = page.getByRole('button', { name: t['tag-check-redirect'], exact: true });
    const status = page.locator('[role=status].sr-only');

    await domain.fill('example.com');
    await check.click();
    await expect(status).toHaveText(t['announcement-redirect-detected']);
    expect(requests).toEqual([{ path: 'https/redirect', method: 'POST', contentType: 'application/json', body: { domain: 'example.com' } }]);
    const result = resultCard(page, t['title-result']);
    await expect(result.locator('.n-tag')).toHaveText(t['label-status-ok']);
    await expect(labeledInput(result, page, t['label-http-url'])).toHaveValue('http://example.com/');
    await expect(labeledInput(result, page, t['label-redirected'])).toHaveValue(t['label-yes']);
    await expect(labeledInput(result, page, t['label-final-url'])).toHaveValue('https://final.example/');
    await expect(labeledInput(result, page, t['label-status-code'])).toHaveValue('301');
    await expect(labeledInput(result, page, t['label-redirect-chain'])).toHaveValue('http://example.com/ → https://www.example.com/');
    await expect(page.locator('.n-card-header__main').getByText(t['title-redirect-chain-details'], { exact: true })).toBeVisible();
    await expect(result.locator('.n-alert')).toHaveCount(0);
    await expect
      .poll(async () => normalizeText(await result.getByTestId('area-content').innerText()))
      .toBe(JSON.stringify(chain, null, 2));

    mode = 'none';
    await domain.fill('plain.example');
    await check.click();
    await expect(status).toHaveText(t['announcement-no-redirect']);
    expect(requests[1]?.body).toEqual({ domain: 'plain.example' });
    await expect(labeledInput(result, page, t['label-http-url'])).toHaveValue('http://plain.example/');
    await expect(labeledInput(result, page, t['label-redirected'])).toHaveValue(t['label-no']);
    await expect(labeledInput(result, page, t['label-final-url'])).toHaveValue('http://plain.example/');
    await expect(labeledInput(result, page, t['label-status-code'])).toHaveValue('200');
    await expect(field(result, page, t['label-redirect-chain'])).toHaveCount(0);
    await expect(result.getByTestId('area-content')).toHaveCount(0);
    await expect(result.locator('.n-alert')).toHaveCount(0);

    mode = 'fallback';
    await domain.fill('timeout.example');
    await check.click();
    await expect(status).toHaveText(t['warning-https-fallback']);
    await expect(result.locator('.n-alert')).toHaveText(t['warning-https-fallback']);
    await expect(labeledInput(result, page, t['label-redirected'])).toHaveValue(t['label-no']);
    await expect(labeledInput(result, page, t['label-final-url'])).toHaveValue('https://timeout.example/');
    await expect(labeledInput(result, page, t['label-status-code'])).toHaveValue('200');
    await expect(labeledInput(result, page, t['label-redirect-chain'])).toHaveValue('');
    await expect
      .poll(async () => normalizeText(await result.getByTestId('area-content').innerText()))
      .toBe('[]');

    mode = 'failed';
    await domain.fill('down.example');
    await check.click();
    await expect(status).toHaveText('Connection refused');
    await expect(result.locator('.n-tag')).toHaveText(t['label-status-failed']);
    await expect(labeledInput(result, page, t['label-http-url'])).toHaveValue('http://down.example/');
    await expect(labeledInput(result, page, t['label-redirected'])).toHaveValue(t['label-no']);
    await expect(labeledInput(result, page, t['label-final-url'])).toHaveValue('');
    await expect(labeledInput(result, page, t['label-status-code'])).toHaveValue('503');
    await expect(result.locator('.n-alert')).toHaveText('Connection refused');
  });

  test('shows translated server errors for every HTTPS check and clears the result', async ({ page }) => {
    const requests = await interceptApi(page, async (request, route) => {
      const code = request.path === 'https/certificate' ? 'INVALID_INPUT' : request.path === 'https/hsts' ? 'TIMEOUT' : 'SSRF_BLOCKED';
      await fulfillJson(route, { error: { code } }, 400);
    });

    await page.goto('/https-tester');
    const status = page.locator('[role=status].sr-only');

    const certPane = page.locator('.n-tab-pane:visible');
    await labeledInput(certPane, page, t['label-host']).fill('invalid host');
    await page.getByRole('button', { name: t['tag-check-certificate'], exact: true }).click();
    await expect(certPane.locator('.c-alert')).toHaveText(serverErrors['invalid-input']);
    await expect(status).toHaveText(serverErrors['invalid-input']);
    await expect(page.locator('.n-card')).toHaveCount(0);

    const hstsPane = await openHttpsTab(page, 1, t['tag-check-hsts']);
    await labeledInput(hstsPane, page, t['label-url']).fill('https://slow.example/');
    await page.getByRole('button', { name: t['tag-check-hsts'], exact: true }).click();
    await expect(hstsPane.locator('.c-alert')).toHaveText(serverErrors.timeout);
    await expect(status).toHaveText(serverErrors.timeout);
    await expect(page.locator('.n-card')).toHaveCount(0);

    const redirectPane = await openHttpsTab(page, 2, t['tag-check-redirect']);
    await labeledInput(redirectPane, page, t['label-domain']).fill('localhost');
    await page.getByRole('button', { name: t['tag-check-redirect'], exact: true }).click();
    await expect(redirectPane.locator('.c-alert')).toHaveText(serverErrors['blocked-address']);
    await expect(status).toHaveText(serverErrors['blocked-address']);
    await expect(page.locator('.n-card')).toHaveCount(0);
    expect(requests.map((request) => request.path)).toEqual(['https/certificate', 'https/hsts', 'https/redirect']);
  });
});

test.describe('short-urls-expander', () => {
  const t = texts('short-urls-expander');

  test('posts trimmed URLs, renders every status and link, and downloads the exact CSV', async ({ page }) => {
    const results = [
      { short: 'https://s.example/quote"one', expanded: 'https://example.com/a"b', ok: true, status: 'expanded' },
      { short: 'https://s.example/failed', expanded: null, ok: false, status: 'failed' },
      { short: 'https://s.example/none', expanded: null, ok: false, status: 'no_redirect' },
      { short: 'https://s.example/blocked', expanded: null, ok: false, status: 'blocked' },
      { short: 'https://s.example/fallback', expanded: 'https://fallback.example/ok', ok: true, status: 'no_redirect', https_fallback: true },
    ];
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('short-urls/expand');
      expect(request.method).toBe('POST');
      expect(request.contentType).toContain('application/json');
      await fulfillJson(route, { results });
    });

    await page.goto('/short-urls-expander');
    const textarea = page.locator('.c-input-text textarea');
    const expand = page.getByRole('button', { name: t['tag-expand-all'], exact: true });
    const status = page.locator('[role=status].sr-only');
    await expect(textarea).toHaveValue('');
    await expect(page.locator('.n-card')).toHaveCount(0);
    await expect(status).toHaveText('');

    await textarea.fill('\n  https://s.example/quote"one  \n\n https://s.example/failed\nhttps://s.example/none\n  https://s.example/blocked  \nhttps://s.example/fallback\n   \n');
    await expand.click();
    await expect(status).toHaveText(t['announcement-complete']);
    expect(requests).toEqual([{
      path: 'short-urls/expand',
      method: 'POST',
      contentType: 'application/json',
      body: { urls: ['https://s.example/quote"one', 'https://s.example/failed', 'https://s.example/none', 'https://s.example/blocked', 'https://s.example/fallback'] },
    }]);
    await expect(page.locator('.n-alert')).toHaveCount(0);

    const result = page.locator('.c-card').filter({ has: page.locator('.c-card-title').getByText(t['title-result'], { exact: true }) });
    await expect(result.locator('table thead th')).toHaveText([
      t['tag-short-url'],
      t['tag-expanded-url'],
      t['tag-link'],
      t['tag-status'],
    ]);
    const rows = result.locator('table tbody tr');
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(0).locator('td').nth(0)).toHaveText('https://s.example/quote"one');
    await expect(rows.nth(0).locator('.c-input-text input')).toHaveValue('https://example.com/a"b');
    await expect(rows.nth(0).locator('a')).toHaveText(t['tag-open-url']);
    await expect(rows.nth(0).locator('a')).toHaveAttribute('href', 'https://example.com/a"b');
    await expect(rows.nth(0).locator('td').nth(3)).toHaveText(t['expanded']);
    await expect(rows.nth(0).locator('td').nth(3)).toHaveCSS('color', 'rgb(0, 128, 0)');

    const expectedStatuses = [t['expanded'], t.failed, t['no-redirect'], t.blocked, t['https-fallback']];
    const okValues = [true, false, false, false, true];
    for (let index = 0; index < results.length; index++) {
      await expect(rows.nth(index).locator('td').nth(0)).toHaveText(results[index]!.short);
      await expect(rows.nth(index).locator('.c-input-text input')).toHaveValue(results[index]!.expanded ?? '');
      await expect(rows.nth(index).locator('td').nth(3)).toHaveText(expectedStatuses[index]!);
      await expect(rows.nth(index).locator('td').nth(3)).toHaveCSS('color', okValues[index] ? 'rgb(0, 128, 0)' : 'rgb(255, 0, 0)');
      if (results[index]!.expanded) {
        await expect(rows.nth(index).locator('a')).toHaveCount(1);
        await expect(rows.nth(index).locator('a')).toHaveAttribute('href', results[index]!.expanded!);
      }
      else {
        await expect(rows.nth(index).locator('a')).toHaveCount(0);
      }
    }

    const downloadButton = page.getByRole('button', { name: t['tag-download-resuls-as-csv'], exact: true });
    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
    expect(download.suggestedFilename()).toBe('expanded_urls.csv');
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    expect(readFileSync(downloadPath as string, 'utf8')).toBe([
      `"${t['short-url']}","${t['expanded-url']}","${t['tag-status']}"`,
      '"https://s.example/quote""one","https://example.com/a""b","Expanded"',
      '"https://s.example/failed","","Failed: this URL could not be expanded."',
      '"https://s.example/none","","No redirect"',
      '"https://s.example/blocked","","Blocked: destination is not public"',
      '"https://s.example/fallback","https://fallback.example/ok","HTTP timed out; HTTPS was checked directly."',
    ].join('\n'));
  });

  test('handles an empty result set and shows invalid input, rate limit and network errors', async ({ page }) => {
    let mode: 'empty' | 'invalid' | 'rate' | 'network' = 'empty';
    const requests = await interceptApi(page, async (request, route) => {
      expect(request.path).toBe('short-urls/expand');
      if (mode === 'empty') {
        await fulfillJson(route, { results: [] });
      }
      else if (mode === 'invalid') {
        await fulfillJson(route, { error: { code: 'INVALID_INPUT' } }, 400);
      }
      else if (mode === 'rate') {
        await fulfillJson(route, { error: { code: 'RATE_LIMITED' } }, 429);
      }
      else {
        await route.abort();
      }
    });

    await page.goto('/short-urls-expander');
    const textarea = page.locator('.c-input-text textarea');
    const expand = page.getByRole('button', { name: t['tag-expand-all'], exact: true });
    const status = page.locator('[role=status].sr-only');

    await textarea.fill('https://s.example/empty');
    await expand.click();
    await expect(status).toHaveText(t['announcement-complete']);
    await expect(page.locator('.n-card')).toHaveCount(0);
    await expect(page.locator('.n-alert')).toHaveCount(0);

    mode = 'invalid';
    await textarea.fill('   \n\n  ');
    await expand.click();
    await expect(page.locator('.n-alert')).toHaveText(serverErrors['invalid-input']);
    await expect(status).toHaveText(serverErrors['invalid-input']);
    await expect(page.locator('.n-card')).toHaveCount(0);
    expect(requests[1]?.body).toEqual({ urls: [] });

    mode = 'rate';
    await textarea.fill('https://s.example/many');
    await expand.click();
    await expect(page.locator('.n-alert')).toHaveText(serverErrors['rate-limited']);
    await expect(status).toHaveText(serverErrors['rate-limited']);
    await expect(page.locator('.n-card')).toHaveCount(0);

    mode = 'network';
    await expand.click();
    await expect(page.locator('.n-alert')).toHaveText(serverErrors.network);
    await expect(status).toHaveText(serverErrors.network);
    await expect(page.locator('.n-card')).toHaveCount(0);
    expect(requests).toHaveLength(4);
  });

  test('clears old rows when a later expansion fails and only downloads when results exist', async ({ page }) => {
    let fail = false;
    await interceptApi(page, async (_request, route) => {
      if (fail) {
        await fulfillJson(route, { error: { code: 'SSRF_BLOCKED' } }, 400);
      }
      else {
        await fulfillJson(route, { results: [{ short: 'https://s.example/ok', expanded: 'https://example.com/ok', ok: true, status: 'expanded' }] });
      }
    });

    await page.goto('/short-urls-expander');
    const textarea = page.locator('.c-input-text textarea');
    const expand = page.getByRole('button', { name: t['tag-expand-all'], exact: true });
    await expect(page.getByRole('button', { name: t['tag-download-resuls-as-csv'], exact: true })).toHaveCount(0);

    await textarea.fill('https://s.example/ok');
    await expand.click();
    const rows = page.locator('.c-card table tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows.locator('td').nth(0)).toHaveText('https://s.example/ok');
    await expect(page.getByRole('button', { name: t['tag-download-resuls-as-csv'], exact: true })).toBeVisible();

    fail = true;
    await textarea.fill('https://s.example/private');
    await expand.click();
    await expect(page.locator('.n-alert')).toHaveText(serverErrors['blocked-address']);
    await expect(page.locator('[role=status].sr-only')).toHaveText(serverErrors['blocked-address']);
    await expect(page.locator('.c-card')).toHaveCount(0);
    await expect(page.getByRole('button', { name: t['tag-download-resuls-as-csv'], exact: true })).toHaveCount(0);
  });
});