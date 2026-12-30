import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['credit-card-checker'].texts;

test('credit-card-checker: shows exact Visa details and rejects a bad check digit', async ({ page }) => {
  await page.goto('/credit-card-checker');
  const cardNumber = page.getByRole('textbox', { name: tool['label-credit-card-number'], exact: true });

  await cardNumber.fill('4111111111111111');
  await expect(page.getByText(tool['title-credit-card-number-info'], { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: tool['label-formatted'], exact: true })).toHaveValue(
    '4111 1111 1111 1111',
  );
  await expect(page.getByRole('textbox', { name: tool['label-pan-truncated'], exact: true })).toHaveValue(
    'XXXX XXXX XXXX 1111',
  );
  await expect(page.getByRole('textbox', { name: tool['label-scheme'], exact: true })).toHaveValue('Visa');
  await expect(page.getByRole('textbox', { name: tool['label-major-industry-identifier'], exact: true })).toHaveValue(
    'Travel and entertainment and banking/financial',
  );
  await expect(page.getByRole('textbox', { name: tool['label-issuer-identifier-number'], exact: true })).toHaveValue(
    '411111111',
  );
  await expect(page.getByRole('textbox', { name: tool['label-cvv-length'], exact: true })).toHaveValue('3');

  await cardNumber.fill('4111111111111112');
  await expect(page.getByRole('alert')).toContainText(tool['tag-invlid-credit-card-number']);
  await expect(page.getByText(tool['title-credit-card-number-info'], { exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: tool['label-formatted'], exact: true })).toHaveCount(0);
});
