import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const hexInput = (page: Page) => page.getByLabel('Hex array to encode:', { exact: true });
const passphraseInput = (page: Page) => page.getByLabel('Niceware passphrase to decode:', { exact: true });
const hexOutput = (page: Page) =>
  formItem(page, 'Converted Niceware passphrase:').getByTestId('area-content');
const passphraseOutputFormItem = (page: Page) => formItem(page, 'Converted to Hex array:');
const passphraseOutput = (page: Page) => passphraseOutputFormItem(page).getByTestId('area-content');
const uppercaseSwitch = (page: Page) =>
  formItem(page, 'Uppercase').locator('.n-switch');
const numberInput = (page: Page, label: string) => formItem(page, label).locator('.n-input-number input');

async function expectOutputText(output: ReturnType<typeof hexOutput>, expected: string) {
  await expect(output).toHaveCount(1);
  await expect.poll(async () => (await output.first().innerText()).trim()).toBe(expected);
}

async function expectNoOutput(output: ReturnType<typeof hexOutput>) {
  await expect.poll(async () => {
    if ((await output.count()) === 0) {
      return '';
    }
    return (await output.first().innerText()).trim();
  }).toBe('');
}

async function setNumber(page: Page, label: string, value: number) {
  const input = numberInput(page, label);
  await input.fill(String(value));
  await input.press('Tab');
}

test.describe('Tool - Niceware bytes to passphrase', () => {
  test('converts hex bytes to Niceware words, accepts whitespace, and reports invalid hex', async ({ page }) => {
    await page.goto('/niceware-bytes-to-passphrase');

    const hexError = page.locator('.c-alert').filter({
      hasText: 'Enter a valid hexadecimal byte array with an even number of bytes (a multiple of 4 hex characters).',
    });
    await expectNoOutput(hexOutput(page));
    await expect(hexError).toHaveCount(0);

    await hexInput(page).fill('1234abcd');
    await expectOutputText(hexOutput(page), 'biomaterial protestation');

    await hexInput(page).fill(' 12 34\n\tab cd ');
    await expectOutputText(hexOutput(page), 'biomaterial protestation');

    await hexInput(page).fill('0000ffff');
    await expectOutputText(hexOutput(page), 'a zyzzyva');

    for (const invalid of ['zz', 'ab', 'abc12', 'not-hex']) {
      await hexInput(page).fill(invalid);
      await expect(hexError).toBeVisible();
      await expect(formItem(page, 'Converted Niceware passphrase:')).toHaveCount(0);
    }

    await hexInput(page).fill('1234abcd');
    await expect(hexError).toHaveCount(0);
    await expectOutputText(hexOutput(page), 'biomaterial protestation');

    await hexInput(page).fill('   \n');
    await expect(hexError).toHaveCount(0);
    await expectNoOutput(hexOutput(page));
  });

  test('decodes passphrases and applies uppercase, grouping and row options', async ({ page }) => {
    await page.goto('/niceware-bytes-to-passphrase');

    const passphraseError = page.locator('.c-alert').filter({
      hasText: 'Enter a valid Niceware passphrase made only of words from the Niceware word list.',
    });
    await expectNoOutput(passphraseOutput(page));
    await expect(passphraseError).toHaveCount(0);

    await passphraseInput(page).fill('biomaterial protestation');
    await expectOutputText(passphraseOutput(page), '1234abcd');

    await passphraseInput(page).fill('BIOMATERIAL\n  Protestation ');
    await expectOutputText(passphraseOutput(page), '1234abcd');

    const uppercase = uppercaseSwitch(page);
    await uppercase.click();
    await expectOutputText(passphraseOutput(page), '1234ABCD');
    await uppercase.click();
    await expectOutputText(passphraseOutput(page), '1234abcd');

    await setNumber(page, 'Group by', 2);
    await expectOutputText(passphraseOutput(page), '1234 abcd');

    await setNumber(page, 'Group by', 1);
    await expectOutputText(passphraseOutput(page), '12 34 ab cd');

    await setNumber(page, 'Split as row by', 2);
    await expectOutputText(passphraseOutput(page), '12 34\nab cd');

    await uppercase.click();
    await setNumber(page, 'Group by', 2);
    await setNumber(page, 'Split as row by', 1);
    await expectOutputText(passphraseOutput(page), '1234\nABCD');

    await passphraseInput(page).fill('a zyzzyva');
    await setNumber(page, 'Group by', 0);
    await setNumber(page, 'Split as row by', 0);
    await expectOutputText(passphraseOutput(page), '0000FFFF');

    await passphraseInput(page).fill('biomaterial zzzznope');
    await expect(passphraseError).toBeVisible();
    await expect(passphraseOutputFormItem(page)).toHaveCount(0);

    await passphraseInput(page).fill('biomaterial protestation');
    await expect(passphraseError).toHaveCount(0);
    await expectOutputText(passphraseOutput(page), '1234ABCD');

    await passphraseInput(page).fill(' \n\t');
    await expect(passphraseError).toHaveCount(0);
    await expectNoOutput(passphraseOutput(page));
  });
});