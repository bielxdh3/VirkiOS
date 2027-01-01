import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['wireguard-config-generator'].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

const textInput = (page: Page, label: string) =>
  page
    .locator('.c-input-text')
    .filter({ has: page.locator('label').getByText(label, { exact: true }) })
    .locator('input');

async function setNumber(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.blur();
  await expect(input).toHaveValue(value);
}

const KEY = '[A-Za-z0-9+/]{43}=';

async function areaTexts(page: Page, count: number) {
  const areas = page.getByTestId('area-content');
  await expect(areas).toHaveCount(count);
  await expect
    .poll(async () => (await areas.nth(0).innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toContain('[Peer]');
  return Promise.all(
    Array.from({ length: count }, async (_, index) => (await areas.nth(index).innerText()).replace(/\r/g, '').trim()),
  );
}

test.describe('Network - wireguard-config-generator', () => {
  test('generates consistent server and client configs for every option', async ({ page }) => {
    await page.goto('/wireguard-config-generator');

    await expect(textInput(page, tool['label-client-allowed-ips'])).toHaveValue('0.0.0.0/0,::/0');
    await textInput(page, tool['label-server-name']).fill('vpn.example.com');
    await setNumber(page, tool['label-server-port'], '51821');
    await textInput(page, tool['label-server-cidr']).fill('10.8.0.1/24');
    await setNumber(page, tool['label-number-of-clients'], '2');
    await textInput(page, tool['label-client-allowed-ips']).fill('0.0.0.0/0, ::/0');
    await textInput(page, tool['label-endpoint-optional']).fill('vpn.example.com:51821');
    await textInput(page, tool['label-dns']).fill('1.1.1.1, 8.8.8.8');

    const generate = page.getByRole('button', { name: tool['tag-generate-configurations'], exact: true });
    await generate.click();
    const [server, client1, client2] = await areaTexts(page, 3);

    const parsed = server.match(
      new RegExp(
        [
          '^\\[Interface\\]',
          '# Name = vpn\\.example\\.com',
          'Address = 10\\.8\\.0\\.1/24',
          `PrivateKey = (${KEY})`,
          `PublicKey = (${KEY})`,
          'ListenPort = 51821',
          'DNS = 1\\.1\\.1\\.1,8\\.8\\.8\\.8',
          'PostUp = iptables -A FORWARD -i %i -j ACCEPT; iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE',
          'PostDown = iptables -D FORWARD -i %i -j ACCEPT; iptables -t nat -D POSTROUTING -o eth0 -j MASQUERADE',
          '',
          '\\[Peer\\]',
          '# Name = Client 1',
          `PublicKey = (${KEY})`,
          `# PrivateKey = (${KEY})`,
          'AllowedIPs = 10\\.8\\.0\\.2/32',
          'Endpoint = vpn\\.example\\.com:51821',
          `PresharedKey = (${KEY})`,
          '',
          '\\[Peer\\]',
          '# Name = Client 2',
          `PublicKey = (${KEY})`,
          `# PrivateKey = (${KEY})`,
          'AllowedIPs = 10\\.8\\.0\\.3/32',
          'Endpoint = vpn\\.example\\.com:51821',
          `PresharedKey = (${KEY})$`,
        ].join('\\n'),
      ),
    );
    expect(parsed).not.toBeNull();
    const [
      ,
      serverPrivate,
      serverPublic,
      peer1Public,
      peer1Private,
      preshared1,
      peer2Public,
      peer2Private,
      preshared2,
    ] = parsed!;
    expect(serverPrivate).not.toBe(serverPublic);
    expect(peer1Private).not.toBe(peer1Public);
    expect(peer2Private).not.toBe(peer2Public);
    expect(preshared1).toBe(preshared2);

    expect(client1).toBe(
      [
        '[Interface]',
        '# Name = Client 1',
        'Address = 10.8.0.2/24',
        `PrivateKey = ${peer1Private}`,
        '',
        '',
        '[Peer]',
        `PublicKey = ${serverPublic}`,
        `PresharedKey = ${preshared1}`,
        'AllowedIPs = 0.0.0.0/0,::/0',
        'Endpoint = vpn.example.com:51821',
      ].join('\n'),
    );
    expect(client2).toBe(
      [
        '[Interface]',
        '# Name = Client 2',
        'Address = 10.8.0.3/24',
        `PrivateKey = ${peer2Private}`,
        '',
        '',
        '[Peer]',
        `PublicKey = ${serverPublic}`,
        `PresharedKey = ${preshared2}`,
        'AllowedIPs = 0.0.0.0/0,::/0',
        'Endpoint = vpn.example.com:51821',
      ].join('\n'),
    );

    const checkbox = formItem(page, tool['label-use-pre-shared-keys']).locator('.n-checkbox');
    await expect(checkbox).toHaveClass(/n-checkbox--checked/);
    await checkbox.click();
    await expect(checkbox).not.toHaveClass(/n-checkbox--checked/);
    await setNumber(page, tool['label-number-of-clients'], '1');
    await textInput(page, tool['label-server-cidr']).fill('10.20.0.1/24');
    await generate.click();

    const [serverNoPsk, clientNoPsk] = await areaTexts(page, 2);
    expect(serverNoPsk).not.toContain('PresharedKey');
    expect(clientNoPsk).not.toContain('PresharedKey');
    expect(serverNoPsk).toContain('AllowedIPs = 10.20.0.2/32');
    expect(serverNoPsk).not.toContain('# Name = Client 2');
    expect(clientNoPsk).toContain('Address = 10.20.0.2/24');
    expect(clientNoPsk).toContain('AllowedIPs = 0.0.0.0/0,::/0');
    expect(clientNoPsk).not.toContain('PresharedKey');
  });

  test('parses an input server configuration, reports parse errors and derives the exact public key', async ({
    page,
  }) => {
    await page.goto('/wireguard-config-generator');
    await page.getByText(tool['tag-input-server-configuration'], { exact: true }).click();
    const input = page.getByPlaceholder(tool['placeholder-put-your-input-configuration-here'], { exact: true });

    await input.fill('garbage');
    await expect(page.locator('.c-alert')).toContainText('Error: No interface found in config:\ngarbage');

    const fixedPrivate = 'yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=';
    const fixedPublic = 'HIgo9xNzJMWLKASShiTqIybxZ0U3wGLiUeJ1PKf8ykw=';
    await input.fill(
      ['[Interface]', 'Address = 192.168.50.1/24', `PrivateKey = ${fixedPrivate}`, 'ListenPort = 51822', 'DNS = 9.9.9.9'].join(
        '\n',
      ),
    );
    await expect(page.locator('.c-alert')).toHaveCount(0);

    const generate = page.getByRole('button', { name: tool['tag-generate-configurations'], exact: true });
    await generate.click();
    const [server, ...clients] = await areaTexts(page, 4);
    expect(clients).toHaveLength(3);

    const header = [
      '[Interface]',
      'Address = 192.168.50.1/24',
      `PrivateKey = ${fixedPrivate}`,
      `PublicKey = ${fixedPublic}`,
      'ListenPort = 51822',
      'DNS = 9.9.9.9',
    ].join('\n');
    expect(server.startsWith(`${header}\n\n[Peer]\n`)).toBe(true);

    const blocks = server.slice(header.length + '\n\n[Peer]\n'.length).split('\n\n[Peer]\n');
    expect(blocks).toHaveLength(3);
    for (let index = 0; index < blocks.length; index++) {
      const match = blocks[index].match(
        new RegExp(
          [
            `# Name = Client ${index + 1}`,
            `PublicKey = (${KEY})`,
            `# PrivateKey = (${KEY})`,
            `AllowedIPs = 192\\.168\\.50\\.${index + 2}/32`,
            `PresharedKey = (${KEY})$`,
          ].join('\\n'),
        ),
      );
      expect(match).not.toBeNull();
      const [, peerPublic, peerPrivate, preshared] = match!;
      expect(peerPrivate).not.toBe(peerPublic);
      expect(clients[index]).toBe(
        [
          '[Interface]',
          `# Name = Client ${index + 1}`,
          `Address = 192.168.50.${index + 2}/24`,
          `PrivateKey = ${peerPrivate}`,
          '',
          '',
          '[Peer]',
          `PublicKey = ${fixedPublic}`,
          `PresharedKey = ${preshared}`,
          'AllowedIPs = 0.0.0.0/0,::/0',
        ].join('\n'),
      );
    }
  });
});