import { type Page, expect, test } from '@playwright/test';

const selectFor = (page: Page, label: string) => page.getByText(label, { exact: true }).locator('..');

async function optionLabels(page: Page, label: string) {
  const select = selectFor(page, label);
  const trigger = select.locator('.c-select-input');
  await trigger.click();
  const options = page.locator('.c-select-dropdown-option:visible');
  await expect(options.first()).toBeVisible();
  const labels = (await options.allInnerTexts()).map((text) => text.trim());
  await trigger.click();
  await expect(options).toHaveCount(0);
  return labels;
}

async function chooseOption(page: Page, label: string, option: string) {
  const select = selectFor(page, label);
  const trigger = select.locator('.c-select-input');
  await trigger.click();
  const entry = select.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(trigger).toContainText(option);
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
}

test.describe('Tool - Translator language pairs', () => {
  test('offers Japanese by its real code from English instead of the bogus "jap" pair', async ({ page }) => {
    await page.goto('/translator');
    await expect(selectFor(page, 'From:').locator('.c-select-input')).toContainText('English');
    await expect(selectFor(page, 'To:').locator('.c-select-input')).toContainText('French');

    const sourceLabels = await optionLabels(page, 'From:');
    expect(sourceLabels).toContain('English');
    expect(sourceLabels).toContain('Japanese');
    expect(sourceLabels).not.toContain('jap');

    const targets = await optionLabels(page, 'To:');
    expect(targets).not.toContain('jap');
    expect(targets).toContain('Japanese');
    expect(targets).toContain('French');

    await chooseOption(page, 'To:', 'Japanese');
    await expect(selectFor(page, 'To:').locator('.c-select-input')).toContainText('Japanese');

    await chooseOption(page, 'From:', 'Japanese');
    await expect(selectFor(page, 'To:').locator('.c-select-input')).toContainText('English');
    const fromJapaneseTargets = await optionLabels(page, 'To:');
    expect(fromJapaneseTargets).toEqual(['English']);
  });
});