import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page
    .locator('.n-form-item')
    .filter({ has: page.locator('.n-form-item-label').getByText(label, { exact: true }) });
const textInput = (page: Page, label: string) => formItem(page, label).locator('input');
const numberInput = (page: Page, label: string) => formItem(page, label).locator('.n-input-number input');

async function choose(page: Page, label: string, option: string) {
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await formItem(page, label).locator('.n-base-selection').click();
  const menu = page.locator('.n-base-select-menu:visible');
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await expect(formItem(page, label).locator('.n-base-selection')).toContainText(option);
}

async function setNumber(page: Page, label: string, value: string) {
  const input = numberInput(page, label);
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function shows(page: Page, expected: string) {
  await expect
    .poll(async () => (await page.getByTestId('area-content').innerText()).replace(/\r/g, '').trim())
    .toBe(expected);
}

test.describe('Tool - Iptables generator', () => {
  test('builds the default rule and applies every action, protocol and chain option', async ({ page }) => {
    await page.goto('/iptables-generator');
    await shows(page, 'iptables -A INPUT -p tcp -j ACCEPT');

    for (const action of ['DROP', 'REJECT', 'ACCEPT']) {
      await choose(page, 'Action:', action);
      await shows(page, `iptables -A INPUT -p tcp -j ${action}`);
    }

    for (const [label, value] of [
      ['UDP', 'udp'],
      ['ICMP', 'icmp'],
      ['IP', 'ip'],
      ['TCP', 'tcp'],
    ]) {
      await choose(page, 'Protocol:', label);
      await shows(page, `iptables -A INPUT -p ${value} -j ACCEPT`);
      const disabled = value !== 'tcp' && value !== 'udp';
      for (const field of ['Source Port:', 'Destination Port:']) {
        if (disabled) {
          await expect(numberInput(page, field)).toBeDisabled();
        } else {
          await expect(numberInput(page, field)).toBeEnabled();
        }
      }
    }

    for (const chain of ['OUTPUT', 'FORWARD', 'PREROUTING', 'INPUT']) {
      await choose(page, 'Chain:', chain);
      await shows(page, `iptables -A ${chain} -p tcp -j ACCEPT`);
    }
  });

  test('includes every address, port and insert-position field', async ({ page }) => {
    await page.goto('/iptables-generator');
    await choose(page, 'Action:', 'DROP');
    await choose(page, 'Protocol:', 'UDP');
    await textInput(page, 'Source IP:').fill('10.0.0.0/8');
    await textInput(page, 'Destination IP:').fill('2001:db8::1');
    await setNumber(page, 'Source Port:', '1000');
    await setNumber(page, 'Destination Port:', '2000');
    await choose(page, 'Chain:', 'PREROUTING');
    await setNumber(page, 'Insert position (empty = append):', '3');

    await shows(
      page,
      'iptables -I PREROUTING 3 -p udp -s 10.0.0.0/8 -d 2001:db8::1 --sport 1000 --dport 2000 -j DROP',
    );

    const order = numberInput(page, 'Insert position (empty = append):');
    await order.fill('');
    await order.press('Enter');
    await order.blur();
    await expect(order).toHaveValue('');
    await shows(
      page,
      'iptables -A PREROUTING -p udp -s 10.0.0.0/8 -d 2001:db8::1 --sport 1000 --dport 2000 -j DROP',
    );

    await choose(page, 'Protocol:', 'ICMP');
    await expect(numberInput(page, 'Source Port:')).toHaveValue('');
    await expect(numberInput(page, 'Destination Port:')).toHaveValue('');
    await shows(page, 'iptables -A PREROUTING -p icmp -s 10.0.0.0/8 -d 2001:db8::1 -j DROP');

    await choose(page, 'Protocol:', 'TCP');
    await setNumber(page, 'Source Port:', '53');
    await setNumber(page, 'Destination Port:', '5353');
    await shows(
      page,
      'iptables -A PREROUTING -p tcp -s 10.0.0.0/8 -d 2001:db8::1 --sport 53 --dport 5353 -j DROP',
    );
  });

  test('rejects malformed addresses and out-of-range ports, then recovers', async ({ page }) => {
    await page.goto('/iptables-generator');

    await textInput(page, 'Source IP:').fill('999.1.1.1');
    await shows(page, 'Error: Enter a valid IPv4 or IPv6 address or CIDR range.');
    await textInput(page, 'Source IP:').fill('');

    await textInput(page, 'Destination IP:').fill('10.0.0.1/33');
    await shows(page, 'Error: Enter a valid IPv4 or IPv6 address or CIDR range.');
    await textInput(page, 'Destination IP:').fill('');

    await setNumber(page, 'Source Port:', '70000');
    await shows(page, 'Error: Ports must be whole numbers from 1 to 65535.');
    await setNumber(page, 'Destination Port:', '0');
    await shows(page, 'Error: Ports must be whole numbers from 1 to 65535.');

    const sourcePort = numberInput(page, 'Source Port:');
    await sourcePort.fill('');
    await sourcePort.press('Enter');
    await sourcePort.blur();
    const destinationPort = numberInput(page, 'Destination Port:');
    await destinationPort.fill('');
    await destinationPort.press('Enter');
    await destinationPort.blur();
    await shows(page, 'iptables -A INPUT -p tcp -j ACCEPT');
  });
});