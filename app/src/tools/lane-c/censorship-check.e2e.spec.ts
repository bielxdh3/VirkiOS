import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['censorship-check'];

test('censorship-check: shows exact country results from fixed Globalping responses', async ({ page }) => {
  const postedBodies: unknown[] = [];
  await page.route(/^https:\/\/api\.globalping\.io\/v1\/measurements(?:\/.*)?$/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-headers': 'content-type',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-origin': '*',
        },
      });
      return;
    }

    if (request.method() === 'POST') {
      postedBodies.push(JSON.parse(request.postData() ?? 'null'));
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ id: 'fixed-measurement' }),
      });
      return;
    }

    expect(request.url()).toBe('https://api.globalping.io/v1/measurements/fixed-measurement');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        status: 'finished',
        results: [
          {
            probe: { country: 'CN', city: 'Beijing', network: 'Fixture Net', asn: 64500 },
            result: { status: 'finished', rawOutput: 'HTTP/1.1 403', statusCode: 403 },
          },
          {
            probe: { country: 'US', city: 'Ashburn', network: 'Fixture Net' },
            result: { status: 'finished', rawOutput: 'HTTP/1.1 200', statusCode: 200 },
          },
        ],
      }),
    });
  });

  await page.goto('/censorship-check');
  await page.getByRole('textbox', { name: tool.input.label, exact: true }).fill('example.com');
  await page.getByRole('textbox', { name: tool.options.countries.label, exact: true }).fill('cn, us');
  await page.getByRole('button', { name: tool.action, exact: true }).click();

  await expect(page.getByRole('textbox', { name: tool.output.label, exact: true })).toHaveValue(
    'example.com\n\nBeijing, China (Fixture Net, AS64500): answers with an error (HTTP 403)\n' +
      'Ashburn, United States (Fixture Net): reachable (HTTP 200)',
  );
  expect(postedBodies).toEqual([
    {
      type: 'http',
      target: 'example.com',
      locations: [{ country: 'CN' }, { country: 'US' }],
      measurementOptions: {
        request: { method: 'HEAD', path: '/', host: 'example.com' },
        protocol: 'HTTPS',
      },
    },
  ]);
});

test('censorship-check: explains an invalid site and makes no request', async ({ page }) => {
  const requests: string[] = [];
  await page.route(/^https:\/\/api\.globalping\.io\/v1\/measurements(?:\/.*)?$/, async (route) => {
    requests.push(`${route.request().method()} ${route.request().url()}`);
    await route.abort();
  });

  await page.goto('/censorship-check');
  await page.getByRole('textbox', { name: tool.input.label, exact: true }).fill('not a site');
  await page.getByRole('button', { name: tool.action, exact: true }).click();

  const error = page.locator('.vk-why span');
  await expect(error.nth(0)).toHaveText(`What happened: ${tool.errors['invalid-input'].what}`);
  await expect(error.nth(1)).toHaveText(`What to do: ${tool.errors['invalid-input'].todo}`);
  await expect(page.locator('[data-test="output"]')).toHaveCount(0);
  expect(requests).toEqual([]);
});
