import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = en.tools['api-tester'].texts;
const apiUrl = 'https://api.example.test/echo?seed=fixture';
const requestBody = '{"request":"known"}';
const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
  'access-control-allow-headers': 'content-type, x-lane-c',
};

async function selectOption(page: Page, index: number, option: string) {
  const select = page.locator('.tool-content .c-select-input').nth(index);
  await select.click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
  await expect(select).toContainText(option);
}

async function expectOutput(page: Page, expected: string) {
  const output = page.getByTestId('area-content').last();
  await expect(output).toBeVisible();
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '').trim()).toBe(expected);
}

test('api-tester: every method and content type sends the known request and shows the exact response', async ({ page }) => {
  const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] as const;
  const contentTypes = ['application/json', 'text/plain'] as const;
  const requests: string[] = [];
  let currentMethod: (typeof methods)[number] = 'GET';
  let currentContentType: (typeof contentTypes)[number] = 'application/json';
  let preflights = 0;

  await page.route('https://api.example.test/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      preflights += 1;
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }

    const url = new URL(request.url());
    expect(request.method()).toBe(currentMethod);
    expect(url.pathname).toBe('/echo');
    expect(url.searchParams.get('seed')).toBe('fixture');
    expect(url.searchParams.get('q')).toBe('space and & plus+');
    expect(request.headers()['x-lane-c']).toBe('known-header');
    expect(request.headers()['content-type']).toBe(currentContentType);
    expect(request.postData()).toBe(currentMethod === 'GET' ? null : requestBody);
    requests.push(request.method());

    await route.fulfill({
      status: 201,
      headers: { ...corsHeaders, 'content-type': currentContentType },
      body:
        currentContentType === 'application/json'
          ? '{"ok":true,"marker":"fixed-json-response"}'
          : 'fixed plain-text response',
    });
  });

  await page.goto('/api-tester');
  await page.getByPlaceholder(texts['placeholder-base-api-url'], { exact: true }).fill(apiUrl);

  const headerList = page.locator('.n-dynamic-input').nth(0);
  await headerList.getByRole('button', { name: texts['tag-add-a-new-http-header'], exact: true }).click();
  await headerList.getByPlaceholder(texts['placeholder-header-name'], { exact: true }).fill('X-Lane-C');
  await headerList.getByPlaceholder(texts['placeholder-value'], { exact: true }).fill('known-header');

  const parameterList = page.locator('.n-dynamic-input').nth(1);
  await parameterList.getByRole('button', { name: texts['tag-add-a-new-query-parameter'], exact: true }).click();
  await parameterList.getByPlaceholder(texts['placeholder-param-name'], { exact: true }).fill('q');
  await parameterList.getByPlaceholder(texts['placeholder-value'], { exact: true }).fill('space and & plus+');

  const bodyInput = page.getByPlaceholder(texts['placeholder-http-query-body'], { exact: true });
  for (const method of methods) {
    currentMethod = method;
    await selectOption(page, 0, method);
    if (method === 'GET') {
      await expect(bodyInput).toHaveCount(0);
    } else {
      await bodyInput.fill(requestBody);
      await expect(bodyInput).toHaveValue(requestBody);
    }

    for (const contentType of contentTypes) {
      currentContentType = contentType;
      await selectOption(page, 1, contentType);
      await page.getByRole('button', { name: texts['tag-call-api'], exact: true }).click();
      await expectOutput(
        page,
        contentType === 'application/json' ? '{\n  "ok": true,\n  "marker": "fixed-json-response"\n}' : 'fixed plain-text response',
      );
    }
  }

  expect(requests).toEqual(methods.flatMap((method) => [method, method]));
  expect(preflights).toBeGreaterThan(0);
});

test('api-tester: shows exact HTTP errors and rejects a malformed URL', async ({ page }) => {
  await page.route('https://api.example.test/**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }

    await route.fulfill({
      status: 422,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
      body: '{"error":"request rejected","code":17}',
    });
  });

  await page.goto('/api-tester');
  await page.getByPlaceholder(texts['placeholder-base-api-url'], { exact: true }).fill('https://api.example.test/rejected');
  await page.getByPlaceholder(texts['placeholder-http-query-body'], { exact: true }).fill(requestBody);
  await page.getByRole('button', { name: texts['tag-call-api'], exact: true }).click();
  await expect(page.locator('.n-alert').last()).toContainText('Status code = 422');
  await expectOutput(page, '{\n  "error": "request rejected",\n  "code": 17\n}');

  await page.getByPlaceholder(texts['placeholder-base-api-url'], { exact: true }).fill('not a URL');
  await page.getByRole('button', { name: texts['tag-call-api'], exact: true }).click();
  await expect(page.locator('.n-alert').last()).toContainText('Status code = -1');
  await expectOutput(page, 'TypeError: Invalid URL');
});

test('api-tester: no-CORS GET clearly explains why its response is hidden', async ({ page }) => {
  const requests: string[] = [];
  await page.route('https://api.example.test/no-cors', async (route) => {
    requests.push(route.request().method());
    await route.fulfill({ status: 200, contentType: 'text/plain', body: 'hidden response body' });
  });

  await page.goto('/api-tester');
  await page.getByPlaceholder(texts['placeholder-base-api-url'], { exact: true }).fill('https://api.example.test/no-cors');
  await selectOption(page, 0, 'GET');
  await selectOption(page, 1, 'text/plain');
  const noCors = page.getByRole('checkbox', { name: texts['tag-no-cors'], exact: true });
  await noCors.click();
  await expect(noCors).toBeChecked();
  await page.getByRole('button', { name: texts['tag-call-api'], exact: true }).click();

  await expect(page.getByText(texts['title-no-cors-response'], { exact: true })).toBeVisible();
  await expect(page.getByText(texts['no-cors-response-description'], { exact: true })).toBeVisible();
  expect(requests).toEqual(['GET']);
  await expect(page.getByTestId('area-content')).toHaveCount(0);
});
