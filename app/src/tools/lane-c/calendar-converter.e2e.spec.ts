import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['calendar-converter'].texts;

test('calendar-converter: every calendar input maps the known 2000-01-01 date back to the same Julian day', async ({
  page,
}) => {
  const tabs = [
    tool['tab-gregorian'],
    tool['tab-julian-day'],
    tool['tab-modified-julian'],
    tool['tab-julian-calendar'],
    tool['tab-gregorian-serial'],
    tool['tab-hebrew'],
    tool['tab-islamic'],
    tool['tab-persian'],
    tool['tab-persian-algorithmic'],
    tool['tab-mayan'],
    tool['tab-indian-civil'],
    tool['tab-french-republican'],
    tool['tab-iso-8601'],
    tool['tab-unix-time'],
    tool['tab-excel-1900-windows'],
    tool['tab-excel-1904-macintosh'],
  ];

  await page.goto('/calendar-converter');
  const dateInputs = page.locator('.n-input-number input:visible');
  await expect(dateInputs).toHaveCount(5);
  await dateInputs.nth(0).fill('1');
  const monthSelect = page.locator('.n-select:visible').first();
  await monthSelect.click();
  const monthsBackToJanuary = await page.evaluate(() => new Date().getMonth());
  for (let month = 0; month < monthsBackToJanuary; month++) {
    await page.keyboard.press('ArrowUp');
  }
  await page.keyboard.press('Enter');
  await expect(monthSelect).toContainText(tool['label-january']);
  await dateInputs.nth(1).fill('2000');
  await dateInputs.nth(2).fill('0');
  await dateInputs.nth(3).fill('0');
  await dateInputs.nth(4).fill('0');
  const updateCalendarsButton = page
    .locator('.n-tabs-pane-wrapper > .n-tab-pane')
    .last()
    .getByRole('button', { name: tool['tag-update-other-calendars'], exact: true });
  await expect(updateCalendarsButton).toHaveCount(1);
  await updateCalendarsButton.click();

  for (const tab of tabs) {
    await page.locator('.n-tabs-tab').getByText(tab, { exact: true }).click();
    await expect(page.locator('.n-tabs-tab--active')).toContainText(tab);
    const converterCount = tab === tool['tab-iso-8601'] ? 2 : 1;
    await expect(updateCalendarsButton).toHaveCount(converterCount);

    for (let converterIndex = 0; converterIndex < converterCount; converterIndex++) {
      if (converterIndex > 0) {
        await page.locator('.n-tabs-tab').getByText(tab, { exact: true }).click();
        await expect(page.locator('.n-tabs-tab--active')).toContainText(tab);
        await expect(updateCalendarsButton).toHaveCount(converterCount);
      }

      await updateCalendarsButton.nth(converterIndex).click();
      await page.locator('.n-tabs-tab').getByText(tool['tab-julian-day'], { exact: true }).click();
      const julianDay = page.locator('.n-input-number input:visible');
      await expect(julianDay).toHaveCount(1);
      const value = Number((await julianDay.inputValue()).replaceAll(',', ''));
      expect(value).toBe(2451544.5);
    }
  }
});
