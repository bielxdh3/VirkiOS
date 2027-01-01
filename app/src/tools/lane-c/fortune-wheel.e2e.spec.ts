import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['fortune-wheel'].texts;

const wheelTitle = (page: Page, count: number) =>
  page.locator('.n-card-header__main').getByText(
    tool['wheel-options-wheeloptions-length'].replace('{0}', String(count)),
    { exact: true },
  );

const optionTexts = async (page: Page) =>
  (await page.locator('.option-text').allInnerTexts()).map((text) => text.trim());

function optionItem(page: Page, text: string): Locator {
  return page.locator('.option-item').filter({
    has: page.locator('.option-text').getByText(text, { exact: true }),
  });
}

test.describe('Gaming - fortune-wheel', () => {
  test('adds, reorders, removes and clears every option on the wheel', async ({ page }) => {
    await page.goto('/fortune-wheel');
    const input = page.getByPlaceholder(tool['placeholder-enter-wheel-option']);
    const addButton = page.getByRole('button', { name: tool['tag-add-option'], exact: true });
    const spinButton = page.getByRole('button', { name: tool['spin-the-wheel'], exact: true });
    const clearButton = page.getByRole('button', { name: tool['tag-clear-all-options'], exact: true });

    await expect(page.getByText(tool['tag-no-options-added-yet-add-some-options-to-start-spinning'])).toBeVisible();
    await expect(addButton).toBeDisabled();
    await expect(spinButton).toBeDisabled();
    await expect(page.locator('svg.wheel path')).toHaveCount(0);

    await input.fill('Alpha');
    await expect(addButton).toBeEnabled();
    await addButton.click();
    await expect(wheelTitle(page, 1)).toBeVisible();
    await expect.poll(() => optionTexts(page)).toEqual(['Alpha']);

    await input.fill('Beta');
    await input.press('Enter');
    await expect(wheelTitle(page, 2)).toBeVisible();
    await expect.poll(() => optionTexts(page)).toEqual(['Alpha', 'Beta']);

    await input.fill('Gamma');
    await addButton.click();
    await expect(wheelTitle(page, 3)).toBeVisible();
    await expect.poll(() => optionTexts(page)).toEqual(['Alpha', 'Beta', 'Gamma']);
    await expect(page.locator('svg.wheel path')).toHaveCount(3);
    await expect
      .poll(async () =>
        (await page.locator('.segment-text').evaluateAll((elements) =>
          elements.map((element) => (element.textContent ?? '').trim()),
        )),
      )
      .toEqual(['Alpha', 'Beta', 'Gamma']);

    await expect(optionItem(page, 'Alpha').locator(`button[title="${tool['title-move-up']}"]`)).toBeDisabled();
    await expect(optionItem(page, 'Gamma').locator(`button[title="${tool['title-move-down']}"]`)).toBeDisabled();

    await optionItem(page, 'Alpha').locator(`button[title="${tool['title-move-down']}"]`).click();
    await expect.poll(() => optionTexts(page)).toEqual(['Beta', 'Alpha', 'Gamma']);
    await optionItem(page, 'Gamma').locator(`button[title="${tool['title-move-up']}"]`).click();
    await expect.poll(() => optionTexts(page)).toEqual(['Beta', 'Gamma', 'Alpha']);
    await expect(page.locator('svg.wheel path')).toHaveCount(3);

    await optionItem(page, 'Beta').locator(`button[title="${tool['title-remove']}"]`).click();
    await expect(wheelTitle(page, 2)).toBeVisible();
    await expect.poll(() => optionTexts(page)).toEqual(['Gamma', 'Alpha']);
    await expect(page.locator('svg.wheel path')).toHaveCount(2);

    await clearButton.click();
    await expect(wheelTitle(page, 0)).toBeVisible();
    await expect(page.getByText(tool['tag-no-options-added-yet-add-some-options-to-start-spinning'])).toBeVisible();
    await expect(page.locator('.option-item')).toHaveCount(0);
    await expect(page.locator('svg.wheel path')).toHaveCount(0);
    await expect(spinButton).toBeDisabled();
  });

  test('spins for the configured duration and optionally removes the winner', async ({ page }) => {
    await page.goto('/fortune-wheel');
    const input = page.getByPlaceholder(tool['placeholder-enter-wheel-option']);
    const addButton = page.getByRole('button', { name: tool['tag-add-option'], exact: true });
    const duration = page
      .locator('.n-form-item')
      .filter({ hasText: tool['label-spin-duration-seconds'] })
      .locator('.n-input-number input');
    const removeWinner = page.getByRole('checkbox', {
      name: tool['checkbox-remove-winner-after-spin'],
      exact: true,
    });

    await input.fill('Winner');
    await addButton.click();

    await duration.fill('1');
    await duration.blur();
    await page.getByRole('button', { name: tool['spin-the-wheel'], exact: true }).click();
    const spinning = page.getByRole('button', { name: tool['spinning'], exact: true });
    await expect(spinning).toBeDisabled();
    await expect(page.locator('.center-placeholder')).toHaveText(tool['spinning']);
    await expect(page.locator('.result-text')).toHaveText('Winner');
    await expect(page.getByRole('button', { name: tool['spin-the-wheel'], exact: true })).toBeEnabled();
    await expect(removeWinner).not.toBeChecked();

    await duration.fill('0');
    await duration.blur();
    await removeWinner.click();
    await expect(removeWinner).toBeChecked();
    await page.getByRole('button', { name: tool['spin-the-wheel'], exact: true }).click();
    await expect(page.locator('.result-text')).toHaveText('Winner');
    await expect(wheelTitle(page, 0)).toBeVisible();
    await expect(page.locator('.option-item')).toHaveCount(0);
    await expect(page.locator('svg.wheel path')).toHaveCount(0);
    await expect(page.getByRole('button', { name: tool['spin-the-wheel'], exact: true })).toBeDisabled();
  });
});