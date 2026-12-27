import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const area = (page: Page) => page.getByTestId('area-content').first();
const values = (page: Page) => page.locator('input').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
const spans = (page: Page) => page.locator('span[font-mono]').allInnerTexts();

test('markdown-to-html: renders headings, emphasis and lists and downloads them', async ({ page }) => {
  await page.goto('/markdown-to-html');
  await page.getByPlaceholder(en.tools['markdown-to-html'].markdownInput).fill('# Title\n\n**bold** and *it*\n\n- a\n- b');
  const expected = '<h1>Title</h1>\n<p><strong>bold</strong> and <em>it</em></p>\n<ul>\n<li>a</li>\n<li>b</li>\n</ul>';
  await expect.poll(async () => (await area(page).innerText()).replace(/\r/g, '').trim()).toBe(expected);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: en.textareaCopyable.download, exact: true }).click(),
  ]);
  expect(readFileSync(await file.path(), 'utf8').trim()).toBe(expected);
});

test('ip-cidr-to-range: shows the first and last address and rejects other text', async ({ page }) => {
  const tool = texts('ip-cidr-to-range');
  await page.goto('/ip-cidr-to-range');
  const input = page.getByPlaceholder(tool['placeholder-ipv4-6-cidr-ie-1-0-0-0-23-or-1-1-1-1-255-255-252-0-or-1-1-1-1-2-2-2-2-or-10-0-0']);
  await input.fill('10.1.2.0/30');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining(['10.1.2.0', '10.1.2.3']));
  await input.fill('not an address');
  await expect(page.getByText(tool['message-invalid-ipv4-6-cidr'])).toBeVisible();
  await expect(page.getByText(tool['title-ipv4-6-range'])).toHaveCount(0);
});

test('cidr-in-cidr: says whether an address is inside the range', async ({ page }) => {
  const tool = texts('cidr-in-cidr');
  await page.goto('/cidr-in-cidr');
  await page.getByPlaceholder(tool['placeholder-the-ipv4-6-cidr']).fill('192.168.0.0/24');
  const candidate = page.getByPlaceholder(tool['placeholder-the-an-ipv4-6-cidr-range-mask-wildcard']);
  await candidate.fill('192.168.0.200');
  await expect(page.getByText(tool['tag-included'], { exact: true })).toBeVisible();
  await expect.poll(() => spans(page)).toEqual(expect.arrayContaining(['192.168.0.0', '192.168.0.255']));
  await candidate.fill('192.168.1.1');
  await expect(page.getByText(tool['tag-not-included'], { exact: true })).toBeVisible();
});

test('ip-include-exclude: removes an address from a range', async ({ page }) => {
  const tool = texts('ip-include-exclude');
  await page.goto('/ip-include-exclude');
  const inputs = page.getByPlaceholder(tool['placeholder-an-ipv4-6-cidr-range-mask-wildcard']);
  await inputs.nth(0).fill('10.0.0.0/30');
  await inputs.nth(1).fill('10.0.0.1');
  await expect(area(page)).toHaveText('10.0.0.0/32, 10.0.0.2/31');
});

test('ipv6-address-converter: converts an address and reports an invalid one', async ({ page }) => {
  const tool = texts('ipv6-address-converter');
  await page.goto('/ipv6-address-converter');
  const input = page.getByPlaceholder(tool['placeholder-the-ipv6-address'], { exact: true });
  await input.fill('::ff');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining([
    '255',
    'FF',
    '11111111',
    '::ff',
    '0:0:0:0:0:0:0:ff',
    `f.f.${'0.'.repeat(30)}ip6.arpa.`,
  ]));
  await input.fill('1.2.3.4');
  await expect(page.getByText(tool['message-invalid-ipv6-address'])).toBeVisible();
  await expect.poll(() => values(page)).not.toContain('255');
});
