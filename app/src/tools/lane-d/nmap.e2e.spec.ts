import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const output = (page: Page) => page.getByTestId('area-content');
const tab = (page: Page, label: string) => page.locator('.n-tabs-tab').getByText(label, { exact: true });

async function choosePreset(page: Page, label: string) {
  await formItem(page, 'Preset:').locator('.n-base-selection').click();
  const option = page.locator('.n-base-select-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(formItem(page, 'Preset:').locator('.n-base-selection')).toContainText(label);
}

test.describe('Tool - Nmap command builder', () => {
  test('builds the command for every preset without duplicating timing', async ({ page }) => {
    await page.goto('/nmap-command-builder');
    const target = page.getByPlaceholder('example.com or 192.168.1.1', { exact: true });

    await expect(output(page)).toHaveText('# ERROR: Target is missing');
    await target.fill('scanme.example.test');
    await expect(output(page)).toHaveText('nmap -T4 scanme.example.test');

    const presets = [
      ['Default Scan', 'nmap -T4 scanme.example.test'],
      ['Quick Scan', 'nmap -T4 -F scanme.example.test'],
      ['Intense Scan', 'nmap -T4 -A -v scanme.example.test'],
      ['Full TCP Scan', 'nmap -sS -p- -T4 scanme.example.test'],
      ['UDP Scan', 'nmap -sU -T4 scanme.example.test'],
      ['Ping Sweep', 'nmap -sn -T4 scanme.example.test'],
      ['No Ping (Stealth Host Discovery)', 'nmap -Pn -T4 scanme.example.test'],
      ['Top Ports (100)', 'nmap --top-ports 100 -T4 scanme.example.test'],
      ['Top Ports (1000)', 'nmap --top-ports 1000 -T4 scanme.example.test'],
      ['Firewall Evasion', 'nmap -f -D RND:10 --data-length 50 -T4 scanme.example.test'],
      ['IPv6 Scan', 'nmap -6 -sS -T4 scanme.example.test'],
      ['Service & Version Deep Scan', 'nmap -sV --version-intensity 9 -T4 scanme.example.test'],
      ['Vulnerability Scan (NSE vuln)', 'nmap --script vuln -T4 scanme.example.test'],
      ['HTTP Enumeration', 'nmap -p 80,443 --script http-enum -T4 scanme.example.test'],
      ['SMB Enumeration', 'nmap --script smb-enum* -T4 scanme.example.test'],
      ['DNS Brute Force', 'nmap --script dns-brute -T4 scanme.example.test'],
      ['FTP Audit', 'nmap --script ftp-* -T4 scanme.example.test'],
      ['SSH Audit', 'nmap --script ssh-* -T4 scanme.example.test'],
      ['Full Recon (OS + Version + Scripts)', 'nmap -A -sC -sV -O -T4 scanme.example.test'],
    ] as const;

    for (const [label, command] of presets) {
      await choosePreset(page, label);
      await expect(output(page)).toHaveText(command);
    }

    await target.fill('  scanme.example.test  ');
    await expect(output(page)).toHaveText('nmap -A -sC -sV -O -T4 scanme.example.test');
    await target.fill('   ');
    await expect(output(page)).toHaveText('# ERROR: Target is missing');
  });

  test('adds every custom option and supports a missing timing', async ({ page }) => {
    await page.goto('/nmap-command-builder');
    const target = page.getByPlaceholder('example.com or 192.168.1.1', { exact: true });
    await target.fill('192.168.1.10');
    await choosePreset(page, 'Default Scan');
    await tab(page, 'Custom').click();

    for (const label of [
      'OS Detection (-O)',
      'Version Detection (-sV)',
      'Default Scripts (-sC)',
      'Traceroute (--traceroute)',
      'Verbose (-v)',
      'Aggressive (-A)',
    ]) {
      await formItem(page, label).locator('.n-switch').click();
    }

    await page.getByPlaceholder('80,443 or 1-65535', { exact: true }).fill('22,80,443');
    const timing = formItem(page, 'Timing (-T)').locator('.n-input-number input');
    await timing.fill('2');
    await timing.press('Tab');
    await page.getByPlaceholder('vuln, http-title, ...', { exact: true }).fill('vuln, http-title');
    await page.getByPlaceholder('scan.txt', { exact: true }).fill('scan.txt');

    await expect(output(page)).toHaveText(
      'nmap -O -sV -sC --traceroute -v -A -p 22,80,443 -T2 --script="vuln, http-title" -oN scan.txt 192.168.1.10',
    );

    await formItem(page, 'Aggressive (-A)').locator('.n-switch').click();
    await expect(output(page)).toHaveText(
      'nmap -O -sV -sC --traceroute -v -p 22,80,443 -T2 --script="vuln, http-title" -oN scan.txt 192.168.1.10',
    );

    await timing.fill('');
    await timing.press('Tab');
    await expect(output(page)).toHaveText(
      'nmap -O -sV -sC --traceroute -v -p 22,80,443 --script="vuln, http-title" -oN scan.txt 192.168.1.10',
    );
  });
});