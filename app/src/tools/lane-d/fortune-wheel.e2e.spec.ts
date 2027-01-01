import { type Page, expect, test } from '@playwright/test';

const optionInput = (page: Page) => page.getByPlaceholder('Enter wheel option', { exact: true });
const addButton = (page: Page) => page.getByRole('button', { name: 'Add Option', exact: true });
const clearButton = (page: Page) => page.getByRole('button', { name: 'Clear All Options', exact: true });
const spinButton = (page: Page) => page.getByRole('button', { name: 'Spin the Wheel!', exact: true });
const options = (page: Page) => page.locator('.option-item');
const optionTexts = async (page: Page) => page.locator('.option-text').allInnerTexts();
const wheel = (page: Page) => page.locator('svg.wheel');
const centerResult = (page: Page) => page.locator('.wheel-center .result-text');
const centerPlaceholder = (page: Page) => page.locator('.wheel-center .placeholder-text');

async function addOption(page: Page, text: string, viaEnter = false) {
  await optionInput(page).fill(text);
  if (viaEnter) {
    await optionInput(page).press('Enter');
  } else {
    await addButton(page).click();
  }
  await expect(optionInput(page)).toHaveValue('');
}

async function setDuration(page: Page, value: string) {
  const input = page
    .locator('.n-form-item')
    .filter({ has: page.getByText('Spin Duration (seconds):', { exact: true }) })
    .locator('.n-input-number input');
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

test.describe('Tool - Fortune wheel', () => {
  test('adds, reorders, removes and clears options while keeping the wheel in sync', async ({ page }) => {
    await page.goto('/fortune-wheel');
    await expect(page).toHaveTitle('Fortune wheel - Virki OS');

    await expect(page.getByText('Wheel Options (0)', { exact: true })).toBeVisible();
    await expect(
      page.getByText('No options added yet. Add some options to start spinning!', { exact: true }),
    ).toBeVisible();
    await expect(addButton(page)).toBeDisabled();
    await expect(spinButton(page)).toBeDisabled();
    await expect(options(page)).toHaveCount(0);
    await expect(wheel(page).locator('path')).toHaveCount(0);

    await optionInput(page).fill('   ');
    await expect(addButton(page)).toBeDisabled();
    await optionInput(page).press('Enter');
    await expect(options(page)).toHaveCount(0);

    await addOption(page, 'Alpha', true);
    await expect(page.getByText('Wheel Options (1)', { exact: true })).toBeVisible();
    expect(await optionTexts(page)).toEqual(['Alpha']);
    await expect(wheel(page).locator('path')).toHaveCount(1);
    await expect(wheel(page).locator('text')).toHaveText(['Alpha']);
    await expect(spinButton(page)).toBeEnabled();

    await addOption(page, 'Beta');
    await addOption(page, 'Gamma');
    expect(await optionTexts(page)).toEqual(['Alpha', 'Beta', 'Gamma']);
    await expect(wheel(page).locator('path')).toHaveCount(3);
    await expect(wheel(page).locator('text')).toHaveText(['Alpha', 'Beta', 'Gamma']);

    const first = options(page).nth(0);
    const last = options(page).nth(2);
    await expect(first.getByTitle('Move up')).toBeDisabled();
    await expect(first.getByTitle('Move down')).toBeEnabled();
    await expect(last.getByTitle('Move up')).toBeEnabled();
    await expect(last.getByTitle('Move down')).toBeDisabled();

    await options(page).nth(1).getByTitle('Move up').click();
    expect(await optionTexts(page)).toEqual(['Beta', 'Alpha', 'Gamma']);
    await expect(wheel(page).locator('text')).toHaveText(['Beta', 'Alpha', 'Gamma']);
    await expect(options(page).nth(0).getByTitle('Move up')).toBeDisabled();

    await options(page).nth(0).getByTitle('Move down').click();
    expect(await optionTexts(page)).toEqual(['Alpha', 'Beta', 'Gamma']);

    await options(page).nth(2).getByTitle('Move up').click();
    expect(await optionTexts(page)).toEqual(['Alpha', 'Gamma', 'Beta']);
    await options(page).nth(1).getByTitle('Move down').click();
    expect(await optionTexts(page)).toEqual(['Alpha', 'Beta', 'Gamma']);

    await addOption(page, '12345678901234567890EXTRA');
    await expect(wheel(page).locator('text').last()).toHaveText('12345678901234567890...');

    await options(page).filter({ hasText: 'Beta' }).getByTitle('Remove').click();
    expect(await optionTexts(page)).toEqual(['Alpha', 'Gamma', '12345678901234567890EXTRA']);
    await expect(page.getByText('Wheel Options (3)', { exact: true })).toBeVisible();
    await expect(wheel(page).locator('path')).toHaveCount(3);

    await options(page).filter({ hasText: '12345678901234567890EXTRA' }).getByTitle('Remove').click();
    expect(await optionTexts(page)).toEqual(['Alpha', 'Gamma']);

    await clearButton(page).click();
    await expect(page.getByText('Wheel Options (0)', { exact: true })).toBeVisible();
    await expect(options(page)).toHaveCount(0);
    await expect(wheel(page).locator('path')).toHaveCount(0);
    await expect(spinButton(page)).toBeDisabled();
  });

  test('spins deterministically to the weighted segment, updates history and shows the spinner state', async ({ page }) => {
    await page.addInitScript(() => {
      Math.random = () => 0.25;
    });

    await page.goto('/fortune-wheel');
    await addOption(page, 'Alpha', true);
    await addOption(page, 'Beta');
    await addOption(page, 'Gamma');
    await setDuration(page, '2');

    await expect(centerPlaceholder(page)).toHaveText('Spin to Win!');
    await spinButton(page).click();
    await expect(page.getByRole('button', { name: 'Spinning...', exact: true })).toBeDisabled();
    await expect(centerPlaceholder(page)).toHaveText('Spinning...');

    await expect(centerResult(page)).toHaveText('Alpha');
    await expect(centerPlaceholder(page)).toHaveCount(0);
    await expect(spinButton(page)).toBeEnabled();
    await expect(wheel(page)).toHaveAttribute('style', /rotate\(2850deg\)/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('fortune-wheel:recent-results'))).toBe('[0]');

    await spinButton(page).click();
    await expect(centerResult(page)).toHaveText('Beta');
    await expect(wheel(page)).toHaveAttribute('style', /rotate\(5580deg\)/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('fortune-wheel:recent-results'))).toBe('[1,0]');
  });

  test('removes the winner after a spin and loads saved state from query parameters', async ({ page }) => {
    await page.addInitScript(() => {
      Math.random = () => 0.25;
    });

    await page.goto('/fortune-wheel');
    await addOption(page, 'Alpha', true);
    await addOption(page, 'Beta');
    await setDuration(page, '0');
    await page.locator('.n-checkbox').filter({ hasText: 'Remove winner after spin' }).click();

    await spinButton(page).click();
    await expect(centerResult(page)).toHaveText('Alpha');
    expect(await optionTexts(page)).toEqual(['Beta']);
    await expect(page.getByText('Wheel Options (1)', { exact: true })).toBeVisible();
    await expect(wheel(page).locator('path')).toHaveCount(1);

    const query = encodeURIComponent(JSON.stringify(['Red', 'Blue', 'Green']));
    await page.goto(`/fortune-wheel?options=${query}&duration=0&removeWinner=true`);
    await expect(page.locator('.option-item .option-text')).toHaveText(['Red', 'Blue', 'Green']);
    await expect(page.getByText('Wheel Options (3)', { exact: true })).toBeVisible();
    await expect(
      page
        .locator('.n-form-item')
        .filter({ has: page.getByText('Spin Duration (seconds):', { exact: true }) })
        .locator('.n-input-number input'),
    ).toHaveValue('0');
    await expect(page.locator('.n-checkbox').filter({ hasText: 'Remove winner after spin' })).toHaveClass(
      /n-checkbox--checked/,
    );
    await expect(wheel(page).locator('text')).toHaveText(['Red', 'Blue', 'Green']);
  });
});