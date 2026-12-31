import { type Page, expect, test } from '@playwright/test';

const resultCard = (page: Page) =>
  page.locator('.c-card').filter({ has: page.getByText('Option 43 Result', { exact: true }) });
const ipInput = (page: Page) =>
  page.getByPlaceholder('Enter your IP Addresses (one per line)', { exact: true });

async function choose(page: Page, label: string, option: string) {
  const trigger = page.getByText(label, { exact: true }).locator('..').locator('.c-select-input');
  await trigger.click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
  await expect(trigger).toContainText(option);
}

test.describe('Tool - Option43 generator', () => {
  test('renders the default Cisco Aironet native result', async ({ page }) => {
    await page.goto('/option43-generator');

    await expect(ipInput(page)).toHaveValue('192.168.0.15');
    const card = resultCard(page);
    await expect(card).toContainText('Raw values:');
    await expect(card).toContainText('Option 43');
    await expect(card).toContainText('Type: "Hexadecimal"');
    await expect(card).toContainText('Value: f104c0a8000f');
  });

  test('renders every Wi-Fi vendor format', async ({ page }) => {
    await page.goto('/option43-generator');
    const card = resultCard(page);

    const cases: { label: string; expected: string[] }[] = [
      { label: 'Cisco Aironet', expected: ['Type: "Hexadecimal"', 'Value: f104c0a8000f'] },
      {
        label: 'Aruba',
        expected: [
          'Type: "IP-Address"',
          'Value: 192.168.0.15',
          'Option 60',
          'Type: "String/ASCII"',
          'Value: "ArubaAP"',
        ],
      },
      {
        label: 'Ruckus SmartZone',
        expected: ['Value: 060c3139322e3136382e302e3135', 'Value: "Ruckus CPE"'],
      },
      { label: 'Ruckus ZoneDirector', expected: ['Value: 030c3139322e3136382e302e3135'] },
      { label: 'Ruckus SmartCellGateway', expected: ['Value: 060c3139322e3136382e302e3135'] },
      { label: 'Ubiquiti', expected: ['Value: 0104c0a8000f'] },
      { label: 'Fortinet (old)', expected: ['Type: "IP-Address"', 'Value: 192.168.0.15'] },
      { label: 'Fortinet (new/CAPWAP)', expected: ['Option 138', 'Value: 192.168.0.15'] },
      { label: 'Netgear', expected: ['Value: 0204c0a8000f'] },
      {
        label: 'Cambium cnMaestro',
        expected: ['Type: "String/ASCII"', 'Value: "https://192.168.0.15"'],
      },
    ];

    for (const { label, expected } of cases) {
      await choose(page, 'Wifi Vendor:', label);
      for (const text of expected) {
        await expect(card).toContainText(text);
      }
    }
  });

  test('renders every DHCP vendor format', async ({ page }) => {
    await page.goto('/option43-generator');
    await choose(page, 'Wifi Vendor:', 'Aruba');
    const card = resultCard(page);

    const cases: { label: string; expected: string[] }[] = [
      {
        label: 'Native',
        expected: [
          'Raw values:',
          'Type: "IP-Address"',
          'Value: 192.168.0.15',
          'Option 60',
          'Type: "String/ASCII"',
          'Value: "ArubaAP"',
        ],
      },
      {
        label: 'Cisco IOS device',
        expected: [
          'Cisco CLI commands:',
          'option 43 ip 192.168.0.15',
          'option 60 ascii "ArubaAP"',
        ],
      },
      {
        label: 'Juniper EX device',
        expected: [
          'Juniper EX CLI commands:',
          'set system services dhcp option 43 ip 192.168.0.15',
          'set system services dhcp option 60 ascii "ArubaAP"',
        ],
      },
      {
        label: 'Juniper SRX device',
        expected: [
          'Juniper SRX CLI commands:',
          'set access address-assignment pool AP_DHCP_POOL family inet dhcp-attributes option 43 ip 192.168.0.15',
          'option 60 ascii "ArubaAP"',
        ],
      },
      {
        label: 'Linux DHCPD',
        expected: [
          'Linux:',
          'Option 43 (IP-address): 192.168.0.15',
          'Option 60 (String): "ArubaAP".',
        ],
      },
      { label: 'Ruckus SmartCellGateway', expected: ['Raw values:', 'Value: 192.168.0.15'] },
      { label: 'Lancom', expected: ['Raw values:', 'Value: 192.168.0.15'] },
      { label: 'Fortinet', expected: ['Raw values:', 'Value: 192.168.0.15'] },
    ];

    for (const { label, expected } of cases) {
      await choose(page, 'DHCP Vendor:', label);
      for (const text of expected) {
        await expect(card).toContainText(text);
      }
    }
  });

  test('handles multiple addresses and rejects invalid input with a clear error', async ({ page }) => {
    await page.goto('/option43-generator');
    const card = resultCard(page);
    const error = page.getByText('Enter one or more valid IPv4 addresses, one per line.', { exact: true });

    await ipInput(page).fill('\n 10.0.0.5 \n192.168.0.15 \n');
    await expect(card).toContainText('Value: f1080a000005c0a8000f');
    await choose(page, 'Wifi Vendor:', 'Aruba');
    await expect(card).toContainText('Value: 10.0.0.5 192.168.0.15');

    for (const invalid of ['', '   \n\n', '192.168.0.15\n999.1.1.1', 'not-an-ip']) {
      await ipInput(page).fill(invalid);
      await expect(error).toBeVisible();
      await expect(resultCard(page)).toHaveCount(0);
    }
    await expect(error).toContainText('Enter one or more valid IPv4 addresses, one per line.');

    await choose(page, 'Wifi Vendor:', 'Cambium cnMaestro');
    await ipInput(page).fill('10.0.0.5');
    await expect(error).toHaveCount(0);
    await expect(resultCard(page)).toBeVisible();
    await expect(resultCard(page)).toContainText('Value: "https://10.0.0.5"');
  });
});