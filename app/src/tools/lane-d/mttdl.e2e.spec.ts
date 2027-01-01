import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const numberInput = (page: Page, label: string) => formItem(page, label).locator('.n-input-number input');
const outputValue = (page: Page, label: string) => formItem(page, label).locator('input');

async function setNumber(page: Page, label: string, value: string) {
  const input = numberInput(page, label);
  await input.fill(value);
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function chooseRaid(page: Page, raidLevel: string) {
  const select = formItem(page, 'RAID Level:').locator('.n-select');
  await select.locator('.n-base-selection').click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  await menu.locator('.n-base-select-option').getByText(raidLevel, { exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(select.locator('.n-base-selection')).toHaveText(raidLevel);
}

async function expectResults(page: Page, hours: string, years: string, probability: string) {
  await expect(outputValue(page, 'MTTDL (hours):')).toHaveValue(hours);
  await expect(outputValue(page, 'MTTDL (years):')).toHaveValue(years);
  await expect(outputValue(page, 'Failure Probability:')).toHaveValue(probability);
}

test.describe('Tool - RAID reliability calculator', () => {
  test('computes MTTDL and failure probability for every RAID level', async ({ page }) => {
    await page.goto('/mttdl-calculator');

    await setNumber(page, 'Number of Drives:', '10');
    await setNumber(page, 'Drive MTBF (hours):', '1000000');
    await setNumber(page, 'Rebuild Time (hours):', '24');
    await setNumber(page, 'Bit Error Rate (BER in 1eX):', '-15');
    await setNumber(page, 'Drive Capacity (TB):', '4');
    await setNumber(page, 'Years for Failure probability:', '5');

    const cases: [string, string, string, string][] = [
      ['RAID 0', '100000.00', '11.42', '35.4868%'],
      ['RAID 1', '4166666666.67', '475646.88', '0.0011%'],
      ['RAID 5', '462962962.96', '52849.65', '0.0095%'],
      ['RAID 6', '57870370.37', '6606.21', '0.0757%'],
      ['RAID 10', '4166666666.67', '475646.88', '0.0011%'],
      ['RAID-Z1', '14711880510.26', '1679438.41', '0.0003%'],
      ['RAID-Z2', '1838985063.78', '209929.80', '0.0024%'],
      ['RAID-Z3', '262712151.97', '29989.97', '0.0167%'],
      ['RAID 50', '1041666666.67', '118911.72', '0.0042%'],
    ];

    for (const [raidLevel, hours, years, probability] of cases) {
      await chooseRaid(page, raidLevel);
      await expectResults(page, hours, years, probability);
    }
  });

  test('shows a clear error for too few drives and recovers with a valid count', async ({ page }) => {
    await page.goto('/mttdl-calculator');
    await chooseRaid(page, 'RAID 6');

    await setNumber(page, 'Number of Drives:', '2');
    await expect(page.getByText('RAID 6 requires at least 4 drives.', { exact: true })).toBeVisible();
    await expect(formItem(page, 'MTTDL (hours):')).toHaveCount(0);
    await expect(formItem(page, 'Failure Probability:')).toHaveCount(0);

    await setNumber(page, 'Number of Drives:', '4');
    await expect(page.getByText('RAID 6 requires at least 4 drives.', { exact: true })).toHaveCount(0);
    await expectResults(page, '55169551913.46', '6297894.05', '0.0001%');

    await chooseRaid(page, 'RAID-Z3');
    await setNumber(page, 'Number of Drives:', '4');
    await expect(page.getByText('RAID-Z3 requires at least 5 drives.', { exact: true })).toBeVisible();
    await chooseRaid(page, 'RAID 50');
    await setNumber(page, 'Number of Drives:', '9');
    await expect(page.getByText('RAID 50 requires at least 10 drives.', { exact: true })).toBeVisible();

    await setNumber(page, 'Number of Drives:', '10');
    await expect(page.getByText('RAID 50 requires at least 10 drives.', { exact: true })).toHaveCount(0);
    await expectResults(page, '1041666666.67', '118911.72', '0.0042%');
  });

  test('shows a clear error when a numeric field is empty', async ({ page }) => {
    await page.goto('/mttdl-calculator');
    await setNumber(page, 'Drive MTBF (hours):', '');

    await expect(page.getByText('Enter valid positive values for all numeric fields.', { exact: true })).toBeVisible();
    await expect(formItem(page, 'MTTDL (hours):')).toHaveCount(0);

    await setNumber(page, 'Drive MTBF (hours):', '500000');
    await expect(page.getByText('Enter valid positive values for all numeric fields.', { exact: true })).toHaveCount(0);
    await expectResults(page, '347222222.22', '39637.24', '0.0126%');
  });
});