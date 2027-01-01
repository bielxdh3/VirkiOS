import { type Page, expect, test } from '@playwright/test';

test.describe('Tool - Resistor calculator', () => {
  const pane = (page: Page) => page.locator('.n-tab-pane:visible');
  const tab = (page: Page, label: string) => page.locator('.n-tabs-tab').getByText(label, { exact: true });
  const alert = (page: Page) => pane(page).locator('.n-alert');
  const result = (page: Page) => pane(page).locator('.n-result');
  const convert = (page: Page) => pane(page).getByRole('button', { name: 'Convert', exact: true });

  async function openTab(page: Page, label: string) {
    await tab(page, label).click();
    await expect(page.locator('.n-tabs-tab--active')).toContainText(label);
  }

  async function choose(page: Page, label: string, option: string) {
    const item = pane(page).locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
    await item.locator('.n-base-selection').click();
    await page.locator('.n-base-select-option:visible').getByText(option, { exact: true }).click();
    await expect(item.locator('.n-base-selection')).toContainText(option);
  }

  async function expectResult(page: Page, title: string, description: string) {
    await expect(result(page).locator('.n-result-header__title')).toHaveText(title);
    await expect(result(page).locator('.n-result-header__description')).toHaveText(description);
  }

  test('converts 4 and 5 band colors to notation, validates order and toggles layouts', async ({ page }) => {
    await page.goto('/resistor-calculator');
    const input = page.getByPlaceholder('e.g. red, violet, brown, gold', { exact: true });
    await expect(result(page)).toHaveCount(0);

    await convert(page).click();
    await expect(alert(page)).toContainText('Please enter exactly 4 valid color bands');
    await expect(result(page)).toHaveCount(0);

    await input.fill('red, violet, red, gold');
    await convert(page).click();
    await expectResult(page, 'Standard Notation', '2k7Ω ±5%');
    await expect(pane(page).locator('.n-tag')).toHaveText(['red', 'violet', 'red', 'gold']);
    await expect(alert(page)).toHaveCount(0);

    await pane(page).locator('.n-radio-button').filter({ hasText: 'Radial' }).click();
    await expect(pane(page).locator('svg circle')).toHaveCount(1);
    await expect(pane(page).locator('svg line')).toHaveCount(2);
    await pane(page).locator('.n-radio-button').filter({ hasText: 'Axial' }).click();
    await expect(pane(page).locator('svg circle')).toHaveCount(0);
    await expect(pane(page).locator('svg rect')).toHaveCount(5);

    await input.fill('red, violet, red, white');
    await convert(page).click();
    await expect(alert(page)).toContainText('Invalid band order');
    await expect(result(page)).toHaveCount(0);

    await input.fill('gold, violet, red, gold');
    await convert(page).click();
    await expect(alert(page)).toContainText('Invalid band order');
    await expect(result(page)).toHaveCount(0);

    await input.fill('gray, black, red, gold');
    await convert(page).click();
    await expect(alert(page)).toHaveCount(0);
    await expectResult(page, 'Standard Notation', '8kΩ ±5%');
    await expect(pane(page).locator('.n-tag')).toHaveText(['gray', 'black', 'red', 'gold']);

    await choose(page, 'Band Count', '5-band');
    await input.fill('red, violet, black, brown, brown');
    await convert(page).click();
    await expectResult(page, 'Standard Notation', '2k7Ω ±1%');
    await expect(pane(page).locator('.n-tag')).toHaveText(['red', 'violet', 'black', 'brown', 'brown']);

    await input.fill('red, violet, black, brown, white');
    await convert(page).click();
    await expect(alert(page)).toContainText('Invalid band order');
    await expect(result(page)).toHaveCount(0);

    await input.fill('not-a-colour, violet, black, brown, brown');
    await convert(page).click();
    await expect(alert(page)).toContainText('Please enter exactly 5 valid color bands');
    await expect(result(page)).toHaveCount(0);
  });

  test('converts notation to 4 and 5 bands and recovers from invalid input', async ({ page }) => {
    await page.goto('/resistor-calculator');
    await openTab(page, 'Notation → Bands');
    const input = page.getByPlaceholder('e.g. 2k7Ω ±5% or 2k7 5%', { exact: true });

    await input.fill('2k7Ω ±5%');
    await convert(page).click();
    await expectResult(page, 'Resistor Bands', 'Result: red, violet, red, gold');
    await expect(pane(page).locator('.n-tag')).toHaveText(['red', 'violet', 'red', 'gold']);
    await expect(alert(page)).toHaveCount(0);

    await choose(page, 'Band Count', '5-band');
    await input.fill('33k 1%');
    await convert(page).click();
    await expectResult(page, 'Resistor Bands', 'Result: orange, orange, black, red, brown');
    await expect(pane(page).locator('.n-tag')).toHaveText(['orange', 'orange', 'black', 'red', 'brown']);

    await input.fill('abc');
    await convert(page).click();
    await expect(alert(page)).toContainText('Invalid notation format');
    await expect(result(page)).toHaveCount(0);

    await choose(page, 'Band Count', '4-band');
    await input.fill('5k5 10%');
    await convert(page).click();
    await expect(alert(page)).toHaveCount(0);
    await expectResult(page, 'Resistor Bands', 'Result: green, green, red, silver');
    await expect(pane(page).locator('.n-tag')).toHaveText(['green', 'green', 'red', 'silver']);
  });

  test('converts numbers to notation with every tolerance and rejects non-positive numbers', async ({ page }) => {
    await page.goto('/resistor-calculator');
    await openTab(page, 'Number → Notation');
    const input = pane(page).locator('.n-input-number input');

    await convert(page).click();
    await expect(alert(page)).toContainText('Please enter a valid positive number.');
    await expect(result(page)).toHaveCount(0);

    await input.fill('2700');
    await input.press('Tab');
    await convert(page).click();
    await expectResult(page, 'Standard Notation', 'Result: 2k7Ω ±5%');
    await expect(alert(page)).toHaveCount(0);

    await choose(page, 'Tolerance', '±10%');
    await convert(page).click();
    await expectResult(page, 'Standard Notation', 'Result: 2k7Ω ±10%');

    await choose(page, 'Tolerance', '±1%');
    await convert(page).click();
    await expectResult(page, 'Standard Notation', 'Result: 2k7Ω ±1%');

    await input.fill('1000000');
    await input.press('Tab');
    await convert(page).click();
    await expectResult(page, 'Standard Notation', 'Result: 1MΩ ±1%');

    await input.fill('3300');
    await input.press('Tab');
    await convert(page).click();
    await expectResult(page, 'Standard Notation', 'Result: 3k3Ω ±1%');

    await input.fill('0');
    await input.press('Tab');
    await convert(page).click();
    await expect(alert(page)).toContainText('Please enter a valid positive number.');
    await expect(result(page)).toHaveCount(0);
  });

  test('converts notation to numeric values in every accepted form and clears stale results on errors', async ({ page }) => {
    await page.goto('/resistor-calculator');
    await openTab(page, 'Notation → Number');
    const input = page.getByPlaceholder('e.g. 2k7Ω ±5% or 2k7 5%', { exact: true });
    await expect(result(page)).toHaveCount(0);

    await input.fill('2k7Ω ±5%');
    await convert(page).click();
    await expectResult(page, 'Numeric Value', 'Result: 2700Ω');
    await expect(alert(page)).toHaveCount(0);

    await input.fill('5k5');
    await convert(page).click();
    await expectResult(page, 'Numeric Value', 'Result: 5500Ω');

    await input.fill('1M2');
    await convert(page).click();
    await expectResult(page, 'Numeric Value', 'Result: 1200000Ω');

    await input.fill('3k3 1%');
    await convert(page).click();
    await expectResult(page, 'Numeric Value', 'Result: 3300Ω');

    await input.fill('not-a-value');
    await convert(page).click();
    await expect(alert(page)).toContainText('Invalid notation format');
    await expect(result(page)).toHaveCount(0);

    await input.fill('');
    await convert(page).click();
    await expect(alert(page)).toContainText('Invalid notation format');
    await expect(result(page)).toHaveCount(0);

    await input.fill('2k4');
    await convert(page).click();
    await expect(alert(page)).toHaveCount(0);
    await expectResult(page, 'Numeric Value', 'Result: 2400Ω');
  });
});