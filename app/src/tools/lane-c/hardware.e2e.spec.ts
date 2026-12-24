import { expect, test } from '@playwright/test';

test.describe('Lane C hardware tools', () => {
  test('keyboard tester shows every selected layout and size and records a real keypress', async ({ page }) => {
    await page.goto('/keyboard-tester');

    const display = page.locator('[data-testid="keyboard-display"]');
    const keyA = display.locator('[data-testid="key-KeyA"]');
    const selects = page.locator('.c-select-input');
    const selectOption = async (selectIndex: number, name: string) => {
      await selects.nth(selectIndex).click();
      await page.locator('.c-select-dropdown-option').getByText(name, { exact: true }).click();
    };
    const layouts = [
      ['QWERTY', 'A'],
      ['AZERTY', 'Q'],
      ['DVORAK', 'A'],
      ['COLEMAK', 'A'],
    ] as const;

    for (const [name, expectedLabel] of layouts) {
      await selectOption(0, name);
      await expect(keyA).toHaveText(expectedLabel);
    }

    for (const [name, columns] of [
      ['Full Size (100%)', 104],
      ['TKL (80%)', 87],
      ['60% Compact', 61],
    ] as const) {
      await selectOption(1, name);
      await expect(display.locator('[data-testid^="key-"]')).toHaveCount(columns);
    }

    await page.keyboard.press('a');
    await expect(keyA).toHaveClass(/bg-green-500\/20/);

    await display.locator('[data-testid="reset-button"]').click();
    await expect(keyA).not.toHaveClass(/bg-green-500\/20/);
  });
});
