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

test('diceware-generator: every language, word count and count control changes the visible output', async ({ page }) => {
  await page.addInitScript(() => {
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
  const words = numberInputs.nth(0);
  const count = numberInputs.nth(1);
  await words.fill('1');
  await words.press('Enter');
  await count.fill('1');
  await count.press('Enter');

  const languageSelect = page.locator('.tool-content .c-select-input');
  const output = page.locator('.diceware-display textarea');
  const pickLanguage = async (label: string) => {
    await languageSelect.click();
    const option = page.locator('.c-select-dropdown:visible .c-select-dropdown-option').filter({
      hasText: new RegExp(`^${label}$`),
    });
    await expect(option).toHaveCount(1);
    await option.click();
    await expect(languageSelect).toHaveText(label);
  };

  const values: Record<string, string> = {};
  const languages = ['English', 'English EFF', 'Spanish', 'Japanese', 'Swedish', 'Russian'];
  const patterns: Record<string, RegExp> = {
    English: /^[a-z'-]+$/,
    'English EFF': /^abacus$/,
    Spanish: /^[a-záéíóúüñ'-]+$/i,
    Japanese: /^[^\x00-\x7F]+$/,
    Swedish: /^[a-zåäöé'-]+$/i,
    Russian: /^[а-яё'-]+$/i,
  };
  for (const label of languages) {
    await pickLanguage(label);
    await expect.poll(async () => (await output.inputValue()).trim()).toMatch(patterns[label]);
    values[label] = (await output.inputValue()).trim();
  }
  expect(values['English EFF']).toBe('abacus');

  await pickLanguage('English EFF');
  await words.fill('2');
  await words.press('Enter');
  await expect.poll(async () => (await output.inputValue()).trim()).toMatch(/^abacus[\s\S]{0,3}abacus$/);
  await words.fill('1');
  await words.press('Enter');
  await count.fill('2');
  await count.press('Enter');
  await expect(output).toHaveValue('abacus\nabacus');
});