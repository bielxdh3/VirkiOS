import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });

async function fillNumber(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.blur();
  await expect(input).toHaveValue(value);
}

interface ParsedWgConfig {
  interface: Record<string, string[]>;
  peers: Record<string, string[]>[];
}

function parseWgConfig(text: string): ParsedWgConfig {
  const result: ParsedWgConfig = { interface: {}, peers: [] };
  let current = result.interface;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    if (line === '[Interface]') {
      current = result.interface;
      continue;
    }
    if (line === '[Peer]') {
      current = {};
      result.peers.push(current);
      continue;
    }
    const match = line.match(/^(# )?([A-Za-z]+) = (.*)$/);
    if (!match) {
      throw new Error(`Unparsed WireGuard line: ${line}`);
    }
    const key = `${match[1] ?? ''}${match[2]}`;
    (current[key] ??= []).push(match[3]);
  }
  return result;
}

function expectKey(value: string | undefined) {
  expect(value).toMatch(/^[A-Za-z0-9+/]{43}=$/);
  expect(Buffer.from(value ?? '', 'base64')).toHaveLength(32);
}

test.describe('Tool - WireGuard config generator', () => {
  test('generates server and client configs from every field and option', async ({ page }) => {
    await page.goto('/wireguard-config-generator');
    const outputs = page.getByTestId('area-content');
    await expect(page.getByRole('textbox', { name: 'Client Allowed IPs:', exact: true })).toHaveValue(
      '0.0.0.0/0,::/0',
    );

    await page.getByRole('textbox', { name: 'Server Name:', exact: true }).fill('vpn.example.test');
    await fillNumber(page, 'Server Port:', '51821');
    await page.getByRole('textbox', { name: 'Server CIDR:', exact: true }).fill('10.9.0.1/24');
    await fillNumber(page, 'Start IP number:', '10');
    await fillNumber(page, 'Number of clients:', '2');
    await page.getByRole('textbox', { name: 'Client Allowed IPs:', exact: true }).fill('0.0.0.0/0, ::/0');
    await page.getByRole('textbox', { name: 'Endpoint (optional):', exact: true }).fill('vpn.example.test:51821');
    await page.getByLabel('DNS', { exact: true }).fill('1.1.1.1, 8.8.8.8');
    await page
      .getByRole('textbox', { name: 'Post-Up rule:', exact: true })
      .fill('iptables -A INPUT -p udp --dport 51821 -j ACCEPT');
    await page
      .getByRole('textbox', { name: 'Post-Down rule:', exact: true })
      .fill('iptables -D INPUT -p udp --dport 51821 -j ACCEPT');

    await page.getByRole('button', { name: 'Generate Configurations', exact: true }).click();
    await expect(outputs).toHaveCount(3);

    const [serverText, client1Text, client2Text] = await Promise.all(
      [0, 1, 2].map(async (index) => (await outputs.nth(index).textContent()) ?? ''),
    );
    const server = parseWgConfig(serverText);
    expect(server.interface['# Name']).toEqual(['vpn.example.test']);
    expect(server.interface.Address).toEqual(['10.9.0.1/24']);
    expectKey(server.interface.PrivateKey?.[0]);
    expectKey(server.interface.PublicKey?.[0]);
    expect(server.interface.ListenPort).toEqual(['51821']);
    expect(server.interface.DNS).toEqual(['1.1.1.1,8.8.8.8']);
    expect(server.interface.PostUp).toEqual(['iptables -A INPUT -p udp --dport 51821 -j ACCEPT']);
    expect(server.interface.PostDown).toEqual(['iptables -D INPUT -p udp --dport 51821 -j ACCEPT']);

    expect(server.peers).toHaveLength(2);
    const [peer1, peer2] = server.peers;
    expect(peer1['# Name']).toEqual(['Client 1']);
    expect(peer1.AllowedIPs).toEqual(['10.9.0.10/32']);
    expect(peer1.Endpoint).toEqual(['vpn.example.test:51821']);
    expectKey(peer1.PublicKey?.[0]);
    expectKey(peer1['# PrivateKey']?.[0]);
    expectKey(peer1.PresharedKey?.[0]);
    expect(peer2['# Name']).toEqual(['Client 2']);
    expect(peer2.AllowedIPs).toEqual(['10.9.0.11/32']);
    expect(peer2.Endpoint).toEqual(['vpn.example.test:51821']);
    expectKey(peer2.PublicKey?.[0]);
    expectKey(peer2['# PrivateKey']?.[0]);
    expect(peer2.PresharedKey).toEqual(peer1.PresharedKey);

    for (const [index, clientText, peer, address] of [
      [1, client1Text, peer1, '10.9.0.10/24'],
      [2, client2Text, peer2, '10.9.0.11/24'],
    ] as const) {
      const client = parseWgConfig(clientText);
      expect(client.interface['# Name']).toEqual([`Client ${index}`]);
      expect(client.interface.Address).toEqual([address]);
      expect(client.interface.PrivateKey).toEqual(peer['# PrivateKey']);
      expectKey(client.interface.PrivateKey?.[0]);
      expect(client.peers).toHaveLength(1);
      expect(client.peers[0].PublicKey).toEqual(server.interface.PublicKey);
      expect(client.peers[0].PresharedKey).toEqual(peer.PresharedKey);
      expect(client.peers[0].AllowedIPs).toEqual(['0.0.0.0/0,::/0']);
      expect(client.peers[0].Endpoint).toEqual(['vpn.example.test:51821']);
    }

    await formItem(page, 'Use Pre Shared Keys').locator('.n-checkbox').click();
    await fillNumber(page, 'Number of clients:', '1');
    await page.getByRole('button', { name: 'Generate Configurations', exact: true }).click();
    await expect(outputs).toHaveCount(2);

    const withoutPskServerText = (await outputs.nth(0).textContent()) ?? '';
    expect(withoutPskServerText).not.toContain('PresharedKey');
    const withoutPskServer = parseWgConfig(withoutPskServerText);
    expect(withoutPskServer.peers).toHaveLength(1);
    expect(withoutPskServer.peers[0]['# Name']).toEqual(['Client 1']);
    expect(withoutPskServer.peers[0].AllowedIPs).toEqual(['10.9.0.10/32']);
    const withoutPskClient = parseWgConfig((await outputs.nth(1).textContent()) ?? '');
    expect(withoutPskClient.interface.Address).toEqual(['10.9.0.10/24']);
    expect(withoutPskClient.peers[0]).not.toHaveProperty('PresharedKey');
  });

  test('loads pasted server settings and reports an invalid configuration', async ({ page }) => {
    await page.goto('/wireguard-config-generator');
    await page.locator('details summary').click();
    const input = page.getByPlaceholder('Put your input configuration here...', { exact: true });
    await input.fill(
      [
        '[Interface]',
        'Address = 10.20.0.1/16',
        'PrivateKey = AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        'ListenPort = 51900',
        'DNS = 9.9.9.9',
        'PostUp = echo up',
        'PostDown = echo down',
      ].join('\n'),
    );

    await expect(page.getByRole('textbox', { name: 'Server CIDR:', exact: true })).toHaveValue('10.20.0.1/16');
    await expect(formItem(page, 'Server Port:').locator('.n-input-number input')).toHaveValue('51900');
    await expect(page.getByLabel('DNS', { exact: true })).toHaveValue('9.9.9.9');
    await expect(page.getByRole('textbox', { name: 'Post-Up rule:', exact: true })).toHaveValue('echo up');
    await expect(page.getByRole('textbox', { name: 'Post-Down rule:', exact: true })).toHaveValue('echo down');

    await input.fill('not a wireguard configuration');
    await expect(page.locator('.c-alert')).toContainText('No interface found in config');
  });
});

const wifiOutput = (page: Page) => page.getByRole('button', { name: 'Copy connection string', exact: true });
async function expectWifiText(page: Page, expected: string) {
  await expect
    .poll(async () => {
      await wifiOutput(page).click();
      return page.evaluate(() => navigator.clipboard.readText());
    })
    .toBe(expected);
}

async function chooseCSelect(page: Page, label: string, option: string) {
  const trigger = page.getByText(label, { exact: true }).locator('..').locator('.c-select-input');
  await trigger.click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
  await expect(trigger).toContainText(option);
}

async function setColor(page: Page, index: number, value: string) {
  await page.locator('.n-color-picker').nth(index).click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(value);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

test.describe('Tool - Wi-Fi QR code generator', () => {
  test('builds the WPA Wi-Fi string, copies it, toggles hidden SSID, changes colors and downloads the PNG', async ({
    page,
  }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/wifi-qr-code-generator');
    const image = page.locator('img[alt="wifi-qrcode"]');
    const downloadButton = page.getByRole('button', { name: 'Download qr-code', exact: true });
    await expect(image).toHaveCount(0);
    await expect(downloadButton).toHaveCount(0);

    await page.getByLabel('SSID:', { exact: true }).fill('Cafe;Guest');
    await expect(image).toHaveCount(0);
    await page.getByLabel('Password:', { exact: true }).fill('pa:ss;word');
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute('src', /^data:image\/png;base64,/);
    await expectWifiText(page, 'WIFI:S:Cafe\\;Guest;T:WPA;P:pa\\:ss\\;word;;');

    await page.getByRole('checkbox', { name: 'Hidden SSID', exact: true }).click();
    await expectWifiText(page, 'WIFI:S:Cafe\\;Guest;T:WPA;P:pa\\:ss\\;word;H:true;');

    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
    expect(download.suggestedFilename()).toBe('qr-code.png');
    const bytes = await readFile((await download.path())!);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.readUInt32BE(16)).toBe(1024);
    expect(bytes.readUInt32BE(20)).toBe(1024);

    const firstSource = await image.getAttribute('src');
    await setColor(page, 0, '#ff0000');
    await setColor(page, 1, '#0000ff');
    await expect.poll(() => image.getAttribute('src')).not.toBe(firstSource);

    await page.getByLabel('SSID:', { exact: true }).fill('');
    await expect(image).toHaveCount(0);
    await expect(downloadButton).toHaveCount(0);
    await expect(wifiOutput(page)).toHaveCount(0);
  });

  test('writes every encryption format and all EAP options, clearing stale output while incomplete', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/wifi-qr-code-generator');
    const image = page.locator('img[alt="wifi-qrcode"]');
    const hidden = page.getByRole('checkbox', { name: 'Hidden SSID', exact: true });
    const anonymous = page.getByRole('checkbox', { name: 'Anonymous?', exact: true });

    await page.getByLabel('SSID:', { exact: true }).fill('Cafe;Guest');
    await page.getByLabel('Password:', { exact: true }).fill('pa:ss;word');

    const modes = [
      {
        option: 'No password',
        expected: 'WIFI:S:Cafe\\;Guest;;',
        hidden: false,
        hasPassword: false,
      },
      {
        option: 'WPA/WPA2/WPA3',
        expected: 'WIFI:S:Cafe\\;Guest;T:WPA;P:pa\\:ss\\;word;;',
        hidden: false,
        hasPassword: true,
      },
      {
        option: 'WPA3-only (No WPA2 fallback)',
        expected: 'WIFI:S:Cafe\\;Guest;T:WPA3;P:pa\\:ss\\;word;R:1;;',
        hidden: false,
        hasPassword: true,
      },
      {
        option: 'WPA2/WPA3 (Mixed Mode)',
        expected: 'WIFI:S:Cafe\\;Guest;T:WPA3;P:pa\\:ss\\;word;;',
        hidden: false,
        hasPassword: true,
      },
      {
        option: 'WEP',
        expected: 'WIFI:S:Cafe\\;Guest;T:WEP;P:pa\\:ss\\;word;;',
        hidden: false,
        hasPassword: true,
      },
    ];

    for (const mode of modes) {
      await chooseCSelect(page, 'Encryption method', mode.option);
      if (mode.hasPassword) {
        await page.getByLabel('Password:', { exact: true }).fill('pa:ss;word');
      } else {
        await expect(page.getByLabel('Password:', { exact: true })).toHaveCount(0);
      }
      await expect(image).toBeVisible();
      await expectWifiText(page, mode.expected);
    }

    await chooseCSelect(page, 'Encryption method', 'WPA3-only (No WPA2 fallback)');
    await page.getByLabel('Password:', { exact: true }).fill('pa:ss;word');
    await hidden.click();
    await expectWifiText(page, 'WIFI:S:Cafe\\;Guest;T:WPA3;P:pa\\:ss\\;word;H:true;R:1;;');
    await chooseCSelect(page, 'Encryption method', 'WPA2/WPA3 (Mixed Mode)');
    await expectWifiText(page, 'WIFI:S:Cafe\\;Guest;T:WPA3;P:pa\\:ss\\;word;H:true;;');
    await chooseCSelect(page, 'Encryption method', 'WEP');
    await expectWifiText(page, 'WIFI:S:Cafe\\;Guest;T:WEP;P:pa\\:ss\\;word;H:true;');
    await hidden.click();

    await chooseCSelect(page, 'Encryption method', 'WPA2-EAP');
    await page.getByLabel('Password:', { exact: true }).fill('pa:ss;word');
    await expect(image).toHaveCount(0);
    await page.getByLabel('Identity:', { exact: true }).fill('alice');
    await chooseCSelect(page, 'EAP method', 'PEAP');
    await expect(image).toHaveCount(0);
    await expect(wifiOutput(page)).toHaveCount(0);

    await chooseCSelect(page, 'EAP Phase 2 method', 'MSCHAPV2');
    await expect(image).toBeVisible();
    await expectWifiText(
      page,
      'WIFI:S:Cafe\\;Guest;T:WPA2-EAP;P:pa\\:ss\\;word;E:PEAP;PH2:MSCHAPV2;I:alice;;',
    );

    let currentPhase2 = true;
    for (const method of [
      'MD5',
      'POTP',
      'GTC',
      'TLS',
      'IKEv2',
      'SIM',
      'AKA',
      "AKA'",
      'TTLS',
      'PWD',
      'LEAP',
      'PSK',
      'FAST',
      'TEAP',
      'EKE',
      'NOOB',
      'PEAP',
    ]) {
      await chooseCSelect(page, 'EAP method', method);
      await expectWifiText(
        page,
        `WIFI:S:Cafe\\;Guest;T:WPA2-EAP;P:pa\\:ss\\;word;E:${method};${currentPhase2 ? 'PH2:MSCHAPV2;' : ''}I:alice;;`,
      );
    }

    await anonymous.click();
    await expectWifiText(
      page,
      'WIFI:S:Cafe\\;Guest;T:WPA2-EAP;P:pa\\:ss\\;word;E:PEAP;PH2:MSCHAPV2;A:anon;;',
    );
    await chooseCSelect(page, 'EAP Phase 2 method', 'None');
    currentPhase2 = false;
    await expectWifiText(page, 'WIFI:S:Cafe\\;Guest;T:WPA2-EAP;P:pa\\:ss\\;word;E:PEAP;A:anon;;');
    await chooseCSelect(page, 'EAP method', 'TLS');
    await expectWifiText(page, 'WIFI:S:Cafe\\;Guest;T:WPA2-EAP;P:pa\\:ss\\;word;E:TLS;A:anon;;');
    await hidden.click();
    await expectWifiText(page, 'WIFI:S:Cafe\\;Guest;T:WPA2-EAP;P:pa\\:ss\\;word;E:TLS;A:anon;H:true;');

    await page.getByLabel('Password:', { exact: true }).fill('');
    await expect(image).toHaveCount(0);
    await expect(wifiOutput(page)).toHaveCount(0);
  });
});

test.describe('Tool - URL builder', () => {
  const output = (page: Page) => page.getByTestId('area-content');

  test('parses every scalar and array parameter type and regenerates the exact URL', async ({ page }) => {
    await page.goto('/url-builder');
    const loadUrl = page.getByRole('textbox', { name: 'Load Url:', exact: true });
    await loadUrl.fill(
      'https://example.test/path?s=hello&n=42&b=true&d=2024-02-29&dt=2024-02-29T12:34:56Z'
        + '&nums[]=1&nums[]=2&words[]=x&words[]=y&bools[]=true&bools[]=false'
        + '&dates[]=2024-02-29&dates[]=2024-03-01&datetimes[]=2024-02-29T12:34:56Z&datetimes[]=2024-03-01T01:02:03Z',
    );
    await page.getByRole('button', { name: 'Parse', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Base URL:', exact: true })).toHaveValue(
      'https://example.test/path',
    );
    await expect
      .poll(async () => (await output(page).innerText()).trim())
      .toBe(
        'https://example.test/path?s=hello&n=42&b=true&d=2024-02-29&dt=2024-02-29T12%3A34%3A56.000Z'
          + '&nums%5B%5D=1&nums%5B%5D=2&words%5B%5D=x&words%5B%5D=y&bools%5B%5D=true&bools%5B%5D=false'
          + '&dates%5B%5D=2024-02-29&dates%5B%5D=2024-03-01'
          + '&datetimes%5B%5D=2024-02-29T12%3A34%3A56.000Z&datetimes%5B%5D=2024-03-01T01%3A02%3A03.000Z',
      );

    const baseUrl = page.getByRole('textbox', { name: 'Base URL:', exact: true });
    await baseUrl.fill('https://other.test:8443/base');
    await expect.poll(async () => (await output(page).innerText()).trim()).toContain('https://other.test:8443/base?s=hello');

    await baseUrl.fill('not a url');
    await expect.poll(async () => (await output(page).innerText()).trim()).toContain('Invalid URL');
  });

  test('shows a clear error for an invalid base URL and hides nothing when empty', async ({ page }) => {
    await page.goto('/url-builder');
    const baseUrl = page.getByRole('textbox', { name: 'Base URL:', exact: true });
    await expect(output(page)).toHaveCount(0);

    await baseUrl.fill('https://direct.test/x');
    await expect.poll(async () => (await output(page).innerText()).trim()).toBe('https://direct.test/x');

    await baseUrl.fill('not a url');
    await expect.poll(async () => (await output(page).innerText()).trim()).toMatch(/Invalid URL/);

    await baseUrl.fill('');
    await expect(output(page)).toHaveCount(0);
  });
});