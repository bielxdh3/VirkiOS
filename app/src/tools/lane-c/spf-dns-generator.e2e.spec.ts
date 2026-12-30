import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = en.tools['spf-dns-generator'].texts;

async function addTag(page: Page, index: number, value: string) {
  const group = page.locator('.tool-content .n-dynamic-tags').nth(index);
  await group.getByRole('button').click();
  const input = group.locator('input');
  await expect(input).toHaveCount(1);
  await input.fill(value);
  await input.press('Enter');
  await expect(group).toContainText(value);
}

test('spf-dns-generator: writes every mechanism, domain and policy as an exact SPF record', async ({ page }) => {
  await page.goto('/spf-dns-generator');
  const output = page.getByTestId('area-content');
  await expect(output).toHaveText('v=spf1 ~all');

  await addTag(page, 0, 'example.com');
  await addTag(page, 1, '192.0.2.1');
  await addTag(page, 2, '2001:db8::1');
  await addTag(page, 3, 'spf.example.com');

  for (const key of ['tag-a', 'tag-mx', 'tag-ptr'] as const) {
    await page.getByRole('checkbox', { name: texts[key], exact: true }).check();
  }

  await page.getByRole('checkbox', { name: texts['tag-exists'], exact: true }).check();
  const exists = page.getByRole('textbox', { name: texts['label-exists-domain-spec'], exact: true });
  await expect(exists).toBeVisible();
  await exists.fill('%{i}.spf.example.net');

  const mechanisms =
    'v=spf1 a:example.com ip4:192.0.2.1 ip6:2001:db8::1 include:spf.example.com ' +
    'a mx ptr exists:%{i}.spf.example.net';
  for (const [key, policy] of [
    ['tag-pass-all', '+all'],
    ['tag-fail-all', '-all'],
    ['tag-softfail-all', '~all'],
    ['tag-neutral-all', '?all'],
  ] as const) {
    const policyRadio = page.getByText(texts[key], { exact: true });
    await expect(policyRadio).toBeVisible();
    await policyRadio.click();
    await expect(output).toHaveText(`${mechanisms} ${policy}`);
  }

  await page.getByRole('checkbox', { name: texts['tag-redirect'], exact: true }).check();
  const redirect = page.getByRole('textbox', { name: texts['label-redirect-domain'], exact: true });
  await expect(redirect).toBeVisible();
  await redirect.fill('example.net');
  await expect(output).toHaveText(`${mechanisms} redirect=example.net`);
});
