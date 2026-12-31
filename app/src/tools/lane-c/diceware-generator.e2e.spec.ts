import { expect, test } from '@playwright/test';

test('diceware-generator: controlled EFF rolls produce the exact requested passphrases', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('diceware-generator:words', '1');
    localStorage.setItem('diceware-generator:count', '2');
    localStorage.setItem('diceware-generator:lang', 'en-eff');
    Object.defineProperty(window.crypto, 'getRandomValues', {
      configurable: true,
      value: (bytes: Uint8Array) => {
        bytes.fill(0);
        return bytes;
      },
    });
  });
  await page.goto('/diceware-generator');

  const numberInputs = page.locator('.tool-content .n-input-number input');
  await expect(numberInputs).toHaveCount(2);
  await expect(numberInputs.nth(0)).toHaveValue('1');
  await expect(numberInputs.nth(1)).toHaveValue('2');
  const languageSelect = page.locator('.tool-content .c-select-input');
  await expect(languageSelect).toHaveCount(1);
  await expect(languageSelect).toHaveText('English EFF');
  await languageSelect.click();
  const languageOption = page.locator('.c-select-dropdown:visible .c-select-dropdown-option').filter({
    hasText: 'English EFF',
  });
  await expect(languageOption).toHaveCount(1);
  await languageOption.click();
  await expect(languageSelect).toHaveText('English EFF');

  const output = page.locator('.diceware-display textarea');
  await expect(output).toHaveValue('abacus\nabacus');
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(output).toHaveValue('abacus\nabacus');
});
