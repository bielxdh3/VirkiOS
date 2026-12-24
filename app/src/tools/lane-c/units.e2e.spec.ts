import { expect, test, type Locator, type Page } from '@playwright/test';

async function unitInput(page: Page, label: string): Promise<Locator> {
  const group = page
    .locator('.n-input-group')
    .filter({ has: page.locator('.n-input-group-label').getByText(label, { exact: true }) });
  await expect(group).toHaveCount(1);

  const input = group.locator('.n-input-number input');
  await expect(input).toHaveCount(1);
  return input;
}

async function expectUnitValue(page: Page, label: string, expected: number) {
  const input = await unitInput(page, label);
  const tolerance = Math.max(Math.abs(expected) * 1e-10, 1e-14);

  await expect
    .poll(async () => {
      const value = (await input.inputValue()).replaceAll(',', '');
      return value !== '' && Math.abs(Number(value) - expected) <= tolerance;
    })
    .toBe(true);
}

async function expectInvalidNumberError(page: Page, route: string, inputLabel: string) {
  await page.goto(route);
  await (await unitInput(page, inputLabel)).fill('');
  await expect(page.getByRole('alert')).toHaveText('Enter a valid number.');

  const inputs = page.locator('.n-input-number input');
  for (let index = 0; index < (await inputs.count()); index++) {
    await expect(inputs.nth(index)).toHaveValue('');
  }
}

test.describe('Tool - Acceleration converter', () => {
  test('converts g-force to every unit with both SI-prefix settings', async ({ page }) => {
    await page.goto('/acceleration-converter');

    const excludePrefixes = page.getByRole('checkbox', { name: 'Exclude SI Prefixes', exact: true });
    await expect(excludePrefixes).toBeChecked();
    await expect(page.locator('.n-input-number input')).toHaveCount(2);

    await (await unitInput(page, 'g-force')).fill('1');
    await expectUnitValue(page, 'g-force', 1);
    await expectUnitValue(page, 'meter per second squared', 9.80665);

    await excludePrefixes.uncheck();
    await expect(page.locator('.n-input-number input')).toHaveCount(2);
    await expectUnitValue(page, 'g-force', 1);
    await expectUnitValue(page, 'meter per second squared', 9.80665);
  });

  test('shows a clear error when the numeric input is empty', async ({ page }) => {
    await expectInvalidNumberError(page, '/acceleration-converter', 'g-force');
  });
});

test.describe('Tool - Angle converter', () => {
  test('converts degrees to every supported unit with both SI-prefix settings', async ({ page }) => {
    await page.goto('/angle-converter');

    const excludePrefixes = page.getByRole('checkbox', { name: 'Exclude SI Prefixes', exact: true });
    await expect(excludePrefixes).toBeChecked();
    await expect(page.locator('.n-input-number input')).toHaveCount(6);

    await (await unitInput(page, 'degree (°)')).fill('180');
    await expectUnitValue(page, 'degree (°)', 180);
    await expectUnitValue(page, 'radian', Math.PI);
    await expectUnitValue(page, 'turn', 0.5);
    await expectUnitValue(page, 'gradian', 200);
    await expectUnitValue(page, 'grad', 200);
    await expectUnitValue(page, 'gon', 200);

    await excludePrefixes.uncheck();
    await expect(page.locator('.n-input-number input')).toHaveCount(6);
    await expectUnitValue(page, 'degree (°)', 180);
    await expectUnitValue(page, 'radian', Math.PI);
    await expectUnitValue(page, 'turn', 0.5);
    await expectUnitValue(page, 'gradian', 200);
    await expectUnitValue(page, 'grad', 200);
    await expectUnitValue(page, 'gon', 200);
  });

  test('shows a clear error when the numeric input is empty', async ({ page }) => {
    await expectInvalidNumberError(page, '/angle-converter', 'degree (°)');
  });
});

test.describe('Tool - Frequency converter', () => {
  test('converts hertz to every supported unit with both SI-prefix settings', async ({ page }) => {
    await page.goto('/frequency-converter');

    const excludePrefixes = page.getByRole('checkbox', { name: 'Exclude SI Prefixes', exact: true });
    await expect(excludePrefixes).toBeChecked();
    await expect(page.locator('.n-input-number input')).toHaveCount(4);

    await (await unitInput(page, 'hertz')).fill('1');
    await expectUnitValue(page, 'hertz', 1);
    await expectUnitValue(page, 'revolutions per minute', 60);
    await expectUnitValue(page, 'degree per second', 360);
    await expectUnitValue(page, 'radian per second', Math.PI * 2);

    await excludePrefixes.uncheck();
    await expect(page.locator('.n-input-number input')).toHaveCount(9);
    await expectUnitValue(page, 'hertz', 1);
    await expectUnitValue(page, 'millihertz', 1_000);
    await expectUnitValue(page, 'kilohertz', 0.001);
    await expectUnitValue(page, 'megahertz', 0.000001);
    await expectUnitValue(page, 'gigahertz', 0.000000001);
    await expectUnitValue(page, 'terahertz', 0.000000000001);
    await expectUnitValue(page, 'revolutions per minute', 60);
    await expectUnitValue(page, 'degree per second', 360);
    await expectUnitValue(page, 'radian per second', Math.PI * 2);
  });

  test('shows a clear error when the numeric input is empty', async ({ page }) => {
    await expectInvalidNumberError(page, '/frequency-converter', 'hertz');
  });
});
