import { type Page, expect, test } from '@playwright/test';

const frameFor = (page: Page) => page.frameLocator('iframe');

const networkInput = (page: Page) => frameFor(page).locator('#network');
const sizeInput = (page: Page) => frameFor(page).locator('#netsize');
const goButton = (page: Page) => frameFor(page).locator('#btn_go');
const rows = (page: Page) => frameFor(page).locator('#calcbody tr');
const warning = (page: Page) => frameFor(page).locator('#notifyModal');

async function expectRow(page: Page, cidr: string, expected: { range: string; usable: string; hosts: string }) {
  const row = frameFor(page).locator(`#calcbody tr[aria-label="${cidr}"]`);
  await expect(row).toHaveCount(1);
  await expect(row.locator('td.row_address')).toHaveText(cidr);
  await expect(row.locator('td.row_range')).toHaveText(expected.range);
  await expect(row.locator('td.row_usable')).toHaveText(expected.usable);
  await expect(row.locator('td.row_hosts')).toHaveText(expected.hosts);
}

async function selectMode(page: Page, label: string) {
  const frame = frameFor(page);
  await frame.locator('.dropdown-toggle').click();
  await frame.getByRole('link', { name: label, exact: true }).click();
}

test.describe('Tool - Visual subnet calculator', () => {
  test('calculates subnet rows, switches every operating mode, and splits and joins subnets', async ({ page }) => {
    await page.goto('/visual-subnet-calculator');
    await expect(page.locator('iframe')).toHaveAttribute(
      'src',
      /visualsubnetcalc\/calc\.html#html=calc\.html&parent=/,
    );
    const frame = frameFor(page);
    await expect(networkInput(page)).toHaveValue('10.0.0.0');
    await expect(sizeInput(page)).toHaveValue('16');

    await networkInput(page).fill('192.168.1.0');
    await sizeInput(page).fill('24');
    await goButton(page).click();

    await expect(rows(page)).toHaveCount(1);
    await expectRow(page, '192.168.1.0/24', {
      range: '192.168.1.0 - 192.168.1.255',
      usable: '192.168.1.1 - 192.168.1.254',
      hosts: '254',
    });

    const modes = [
      { label: 'Mode - AWS', usable: '192.168.1.4 - 192.168.1.254', hosts: '251' },
      { label: 'Mode - Azure', usable: '192.168.1.4 - 192.168.1.254', hosts: '251' },
      { label: 'Mode - GCP', usable: '192.168.1.2 - 192.168.1.253', hosts: '252' },
      { label: 'Mode - OCI', usable: '192.168.1.2 - 192.168.1.254', hosts: '253' },
      { label: 'Mode - Standard', usable: '192.168.1.1 - 192.168.1.254', hosts: '254' },
    ];
    for (const mode of modes) {
      await selectMode(page, mode.label);
      const row = frame.locator('tr[aria-label="192.168.1.0/24"]');
      await expect(row.locator('td.row_usable')).toHaveText(mode.usable);
      await expect(row.locator('td.row_hosts')).toHaveText(mode.hosts);
    }

    await frame.locator('tr[aria-label="192.168.1.0/24"] td.split').click();
    await expect(rows(page)).toHaveCount(2);
    await expectRow(page, '192.168.1.0/25', {
      range: '192.168.1.0 - 192.168.1.127',
      usable: '192.168.1.1 - 192.168.1.126',
      hosts: '126',
    });
    await expectRow(page, '192.168.1.128/25', {
      range: '192.168.1.128 - 192.168.1.255',
      usable: '192.168.1.129 - 192.168.1.254',
      hosts: '126',
    });

    await frame.locator('td.join[aria-label="192.168.1.0/24 Join"]').click();
    await expect(rows(page)).toHaveCount(1);
    await expectRow(page, '192.168.1.0/24', {
      range: '192.168.1.0 - 192.168.1.255',
      usable: '192.168.1.1 - 192.168.1.254',
      hosts: '254',
    });

    await networkInput(page).fill('10.0.0.42');
    await sizeInput(page).fill('32');
    await goButton(page).click();
    await expectRow(page, '10.0.0.42/32', {
      range: '10.0.0.42',
      usable: '10.0.0.42',
      hosts: '1',
    });

    await networkInput(page).fill('10.0.0.0');
    await sizeInput(page).fill('31');
    await goButton(page).click();
    await expectRow(page, '10.0.0.0/31', {
      range: '10.0.0.0 - 10.0.0.1',
      usable: '10.0.0.0 - 10.0.0.1',
      hosts: '2',
    });
  });

  test('warns about off-boundary networks, rejects invalid input with specific messages, and recovers', async ({ page }) => {
    await page.goto('/visual-subnet-calculator');
    const frame = frameFor(page);
    const modal = warning(page);
    const modalBody = modal.locator('#notifyModalDescription');
    const closeModal = async () => {
      await modal.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(modal).toBeHidden();
      await expect(frame.locator('.modal-backdrop')).toHaveCount(0);
    };

    await networkInput(page).fill('192.168.1.7');
    await sizeInput(page).fill('24');
    await goButton(page).click();
    await expect(modal).toBeVisible();
    await expect(modalBody).toContainText('not on a network boundary');
    await expect(modalBody).toContainText('192.168.1.7 -> 192.168.1.0');
    await expect(networkInput(page)).toHaveValue('192.168.1.0');
    await closeModal();
    await expectRow(page, '192.168.1.0/24', {
      range: '192.168.1.0 - 192.168.1.255',
      usable: '192.168.1.1 - 192.168.1.254',
      hosts: '254',
    });

    await networkInput(page).fill('999.1.1.1');
    await sizeInput(page).fill('24');
    await goButton(page).click();
    await expect(modal).toBeVisible();
    await expect(modalBody).toContainText('Please correct the errors in the form!');
    await expect(frame.locator('.tooltip.show .tooltip-inner').filter({ hasText: 'Must be a valid IPv4 Address' })).toHaveCount(1);
    await expectRow(page, '192.168.1.0/24', {
      range: '192.168.1.0 - 192.168.1.255',
      usable: '192.168.1.1 - 192.168.1.254',
      hosts: '254',
    });
    await closeModal();

    await networkInput(page).fill('192.168.1.0');
    await sizeInput(page).fill('33');
    await goButton(page).click();
    await expect(modal).toBeVisible();
    await expect(modalBody).toContainText('Please correct the errors in the form!');
    await expect(
      frame.locator('.tooltip.show .tooltip-inner').filter({ hasText: 'Network size must be between /0 and /32' }),
    ).toHaveCount(1);
    await closeModal();

    await selectMode(page, 'Mode - AWS');
    await sizeInput(page).fill('29');
    await goButton(page).click();
    await expect(modal).toBeVisible();
    await expect(
      frame
        .locator('.tooltip.show .tooltip-inner')
        .filter({ hasText: 'AWS Mode - Network size must be between /0 and /28' }),
    ).toHaveCount(1);
    await closeModal();

    await selectMode(page, 'Mode - Standard');
    await networkInput(page).fill('10.1.2.0');
    await sizeInput(page).fill('24');
    await goButton(page).click();
    await expectRow(page, '10.1.2.0/24', {
      range: '10.1.2.0 - 10.1.2.255',
      usable: '10.1.2.1 - 10.1.2.254',
      hosts: '254',
    });
  });
});