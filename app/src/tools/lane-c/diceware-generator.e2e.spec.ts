import { type Page, expect, test } from '@playwright/test';

async function seedDiceware(page: Page, seed: number) {
  await page.addInitScript((initialSeed) => {
    const state = window as unknown as { __laneCDiceSeed: number };
    state.__laneCDiceSeed = initialSeed;
    Object.defineProperty(window.crypto, 'getRandomValues', {
      configurable: true,
      value: (bytes: Uint8Array) => {
        bytes.fill(state.__laneCDiceSeed);
        return bytes;
      },
    });
  }, seed);
}

test('diceware-generator: controlled EFF rolls produce the exact requested passphrases', async ({ page }) => {
  await seedDiceware(page, 0);
  await page.addInitScript(() => {
    localStorage.setItem('diceware-generator:words', '1');
    localStorage.setItem('diceware-generator:count', '2');
    localStorage.setItem('diceware-generator:lang', 'en-eff');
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
  await seedDiceware(page, 1);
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

  const expected: Record<string, string> = {
    English: 'cx',
    'English EFF': 'dating',
    Spanish: 'aliar',
    Japanese: 'gentei',
    Swedish: 'ening',
    Russian: 'выпад',
  };
  for (const [label, word] of Object.entries(expected)) {
    await pickLanguage(label);
    await expect(output).toHaveValue(word);
  }

  await pickLanguage('English EFF');
  await words.fill('2');
  await words.press('Enter');
  await expect(output).toHaveValue('dating dating');
  await words.fill('1');
  await words.press('Enter');
  await count.fill('2');
  await count.press('Enter');
  await expect(output).toHaveValue('dating\ndating');
});
