import { type Page, expect, test } from '@playwright/test';

const values = (page: Page) => page.locator('input').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
const field = (page: Page, id: string) => page.getByTestId(id).locator('input');

async function ibanInfo(page: Page) {
  const keys = await page.locator('.c-key-value-list__key').allInnerTexts();
  const shown = await page.locator('.c-key-value-list__value').allInnerTexts();
  return Object.fromEntries(keys.map((key, index) => [key.trim(), shown[index].trim()]));
}

test('percentage-calculator: works out the three results', async ({ page }) => {
  await page.goto('/percentage-calculator');
  await field(page, 'percentageX').pressSequentially('123\n');
  await field(page, 'percentageY').pressSequentially('456\n');
  await expect(field(page, 'percentageResult')).toHaveValue('560.88');
  await field(page, 'numberX').pressSequentially('123\n');
  await field(page, 'numberY').pressSequentially('456\n');
  await expect(field(page, 'numberResult')).toHaveValue('26.973684210526315');
  await field(page, 'numberFrom').pressSequentially('123\n');
  await field(page, 'numberTo').pressSequentially('456\n');
  await expect(field(page, 'percentageIncreaseDecrease')).toHaveValue('270.7317073170732');
});

test('current-loop-4-20ma-converter: converts, swaps and reports a loop failure', async ({ page }) => {
  await page.goto('/current-loop-4-20ma-converter');
  const input = field(page, 'converter-input');
  await input.fill('16');
  await input.press('Enter');
  await expect(page.getByTestId('converter-output')).toHaveText('7.5 bar');
  await page.getByTestId('swap-direction').click();
  await expect(input).toHaveValue('7.5');
  await expect(page.getByTestId('converter-output')).toHaveText('16 mA');
  await page.getByTestId('swap-direction').click();
  await input.fill('2');
  await input.press('Enter');
  await expect(page.getByTestId('input-status')).toContainText('Low failure');
  await page.getByTestId('signal-preset').click();
  await page.locator('.c-select-dropdown-option').filter({ hasText: '0-20 mA' }).click();
  await input.fill('10');
  await input.press('Enter');
  await expect(page.getByTestId('converter-output')).toHaveText('5 bar');
});

test('iban-validator-and-parser: reads a valid IBAN and explains an invalid one', async ({ page }) => {
  await page.goto('/iban-validator-and-parser');
  const input = page.getByTestId('iban-input');
  await input.fill('DE89 3704 0044 0532 0130 00');
  await expect.poll(() => ibanInfo(page)).toMatchObject({
    'Is IBAN valid ?': 'Yes',
    'Country code': 'DE',
    'BBAN': '370400440532013000',
    'Country': 'Germany / The Federal Republic of Germany',
    'BIC': 'COBADEFFXXX',
  });
  await input.fill('FR7630006060011234567890189');
  await expect.poll(() => ibanInfo(page)).toMatchObject({
    'Is IBAN valid ?': 'No',
    'IBAN errors': 'Wrong account bank branch checksum\nWrong IBAN checksum',
    'Country': 'N/A',
  });
});

test('uuid-converter: writes every form and reports an invalid UUID', async ({ page }) => {
  await page.goto('/uuid-converter');
  const input = page.getByPlaceholder('Your UUID with/without hyphen');
  await input.fill('d9428888-122b-11e1-b85c-61cd3cbb3210');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining([
    'D9428888122B11E1B85C61CD3CBB3210',
    'd9428888122b11e1b85c61cd3cbb3210',
    '1',
  ]));
  await input.fill('d9428888');
  await expect(page.getByText('This is not a valid UUID.')).toBeVisible();
});
