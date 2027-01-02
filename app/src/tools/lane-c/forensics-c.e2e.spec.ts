import { expect, test, type Page } from '@playwright/test';

async function chooseKernel(page: Page, kernel: string) {
  const select = page.locator('.c-select-input');
  await expect(select).toHaveCount(1);
  await select.click();
  const option = page.locator('.c-select-dropdown-option').filter({ hasText: kernel });
  await expect(option).toHaveCount(1);
  await expect(option).toBeVisible();
  await option.click();
}

test.describe('Tool - EMV TLV decoder', () => {
  test('decodes an exact currency tag for every kernel option', async ({ page }) => {
    await page.goto('/emv-tlv-decoder');
    const tlvInput = page.locator('.n-form-item').filter({ hasText: 'TLV Hex Input' }).locator('textarea');
    await expect(tlvInput).toHaveCount(1);
    await tlvInput.fill('5F2A020978');

    const parseButton = page.getByRole('button', { name: 'Parse TLV', exact: true });
    const kernelCases = [
      { kernel: 'Generic', description: '' },
      { kernel: 'Visa', description: 'Transaction Currency Code' },
      { kernel: 'Mastercard', description: 'Transaction Currency Code' },
      { kernel: 'JCB', description: 'Transaction Currency Code' },
      { kernel: 'AMEX', description: 'Transaction Currency Code' },
    ];

    for (const { kernel, description } of kernelCases) {
      if (kernel !== 'Generic') {
        await chooseKernel(page, kernel);
      }

      await parseButton.click();
      const row = page.getByRole('row').filter({ hasText: '5F2A' });
      await expect(row).toHaveCount(1);
      await expect(row.getByRole('cell')).toHaveText(['5F2A', '02', '0978', description, '—']);
    }
  });

  test('shows a clear error and no decoded row for malformed hex', async ({ page }) => {
    await page.goto('/emv-tlv-decoder');
    const tlvInput = page.locator('.n-form-item').filter({ hasText: 'TLV Hex Input' }).locator('textarea');
    await expect(tlvInput).toHaveCount(1);
    await tlvInput.fill('GG');
    await page.getByRole('button', { name: 'Parse TLV', exact: true }).click();

    await expect(page.getByText('Error: Invalid EMV TLV data', { exact: true })).toBeVisible();
    await expect(page.getByRole('row')).toHaveCount(1);
  });
});

test('ad-ldap-searcher: finds a unique LDAP attribute and reports no results for an absent term', async ({ page }) => {
  await page.goto('/ad-ldap-searcher');
  const search = page.getByPlaceholder('Search Active Directory LDAP mapping', { exact: true });
  const table = page.getByRole('table');
  await search.fill('givenName');
  const resultRows = table.locator('tbody > tr');
  await expect(resultRows).toHaveCount(1);
  const values = resultRows.locator('td input');
  await expect(values).toHaveCount(3);
  await expect(values.nth(0)).toHaveValue('General');
  await expect(values.nth(1)).toHaveValue('First Name');
  await expect(values.nth(2)).toHaveValue('givenName');

  await search.fill('no-existing-ldap-attribute');
  await expect(page.getByText('No results', { exact: true })).toBeVisible();
  await expect(table).toHaveCount(0);
});
