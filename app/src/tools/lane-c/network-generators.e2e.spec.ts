import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toBe(expected);
}

async function chooseNSelect(select: Locator, option: string) {
  const page = select.page();
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
}

async function setNumberField(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.blur();
}

test.describe('Network - iptables-generator', () => {
  const tool = texts('iptables-generator');
  const select = (page: Page, label: string) => formItem(page, label).locator('.n-select');
  const textInput = (page: Page, label: string) => formItem(page, label).locator('input');

  test('builds append and insert commands for every action, protocol, chain and port option', async ({ page }) => {
    await page.goto('/iptables-generator');
    const output = page.getByTestId('area-content');
    await shows(output, 'iptables -A INPUT -p tcp -j ACCEPT');

    await chooseNSelect(select(page, tool['label-action']), tool['label-drop']);
    await chooseNSelect(select(page, tool['label-protocol']), tool['label-udp']);
    await textInput(page, tool['label-source-ip']).fill('10.0.0.1');
    await textInput(page, tool['label-destination-ip']).fill('10.0.0.2');
    await setNumberField(page, tool['label-source-port'], '53');
    await setNumberField(page, tool['label-destination-port'], '12345');
    await chooseNSelect(select(page, tool['label-chain']), tool['label-output']);
    await setNumberField(page, tool['label-rule-order'], '3');
    await shows(
      output,
      'iptables -I OUTPUT 3 -p udp -s 10.0.0.1 -d 10.0.0.2 --sport 53 --dport 12345 -j DROP',
    );

    await chooseNSelect(select(page, tool['label-action']), tool['label-reject']);
    await chooseNSelect(select(page, tool['label-protocol']), tool['label-icmp']);
    await expect(formItem(page, tool['label-source-port']).locator('.n-input-number input')).toBeDisabled();
    await expect(formItem(page, tool['label-destination-port']).locator('.n-input-number input')).toBeDisabled();
    await expect(formItem(page, tool['label-source-port']).locator('.n-input-number input')).toHaveValue('');
    await shows(output, 'iptables -I OUTPUT 3 -p icmp -s 10.0.0.1 -d 10.0.0.2 -j REJECT');

    for (const [protocolKey, chainKey, expected] of [
      ['label-tcp', 'label-input', 'iptables -A INPUT -p tcp -s 10.0.0.1 -d 10.0.0.2 -j REJECT'],
      ['label-udp', 'label-forward', 'iptables -A FORWARD -p udp -s 10.0.0.1 -d 10.0.0.2 -j REJECT'],
      ['label-ip', 'label-prerouting', 'iptables -A PREROUTING -p ip -s 10.0.0.1 -d 10.0.0.2 -j REJECT'],
    ] as const) {
      await chooseNSelect(select(page, tool['label-protocol']), tool[protocolKey]);
      await chooseNSelect(select(page, tool['label-chain']), tool[chainKey]);
      await setNumberField(page, tool['label-rule-order'], '');
      await shows(output, expected);
    }

    await chooseNSelect(select(page, tool['label-action']), tool['label-accept']);
    await chooseNSelect(select(page, tool['label-protocol']), tool['label-tcp']);
    await textInput(page, tool['label-source-ip']).fill('');
    await textInput(page, tool['label-destination-ip']).fill('');
    await setNumberField(page, tool['label-destination-port'], '8080');
    await shows(output, 'iptables -A PREROUTING -p tcp --dport 8080 -j ACCEPT');
    await setNumberField(page, tool['label-destination-port'], '');
    await setNumberField(page, tool['label-source-port'], '22');
    await shows(output, 'iptables -A PREROUTING -p tcp --sport 22 -j ACCEPT');
    await setNumberField(page, tool['label-rule-order'], '1');
    await shows(output, 'iptables -I PREROUTING 1 -p tcp --sport 22 -j ACCEPT');
  });
});

test.describe('Network - ufw-generator', () => {
  const tool = texts('ufw-generator');
  const select = (page: Page, label: string) => formItem(page, label).locator('.n-select');
  const textInput = (page: Page, label: string) => formItem(page, label).locator('input');

  test('generates every action, direction and protocol and reports missing ports', async ({ page }) => {
    await page.goto('/ufw-generator');
    const output = page.getByTestId('area-content');
    await expect(output).toBeVisible();
    await shows(output, 'Error: Missing port');

    await textInput(page, tool['label-port']).fill('80');
    await shows(output, 'ufw allow in proto tcp to any port 80');

    await chooseNSelect(select(page, tool['label-action']), tool['label-deny']);
    await chooseNSelect(select(page, tool['label-direction']), tool['label-outgoing']);
    await chooseNSelect(select(page, tool['label-protocol']), tool['label-udp']);
    await textInput(page, tool['label-port-to-range']).fill('443');
    await shows(output, 'ufw deny out proto udp to any port 80:443');

    await chooseNSelect(select(page, tool['label-action']), tool['label-reject']);
    await chooseNSelect(select(page, tool['label-direction']), tool['label-incoming']);
    await chooseNSelect(select(page, tool['label-protocol']), tool['label-any']);
    await textInput(page, tool['label-port']).fill('8080');
    await textInput(page, tool['label-port-to-range']).fill('');
    await textInput(page, tool['label-from-ip']).fill('192.168.1.10');
    await textInput(page, tool['label-to-ip']).fill('10.0.0.5');
    await textInput(page, tool['label-interface']).fill('eth0');
    await formItem(page, tool['label-logging']).locator('.n-switch').click();
    await textInput(page, tool['label-comment']).fill(`allow "web"; it's`);
    await shows(
      output,
      `ufw reject out on eth0 log from 192.168.1.10 to 10.0.0.5 port 8080 comment 'allow "web"; its'`,
    );

    await chooseNSelect(select(page, tool['label-action']), tool['label-limit']);
    await chooseNSelect(select(page, tool['label-direction']), tool['label-incoming']);
    await chooseNSelect(select(page, tool['label-protocol']), tool['label-tcp']);
    await textInput(page, tool['label-port']).fill('22');
    await textInput(page, tool['label-from-ip']).fill('');
    await textInput(page, tool['label-to-ip']).fill('');
    await textInput(page, tool['label-interface']).fill('');
    await formItem(page, tool['label-logging']).locator('.n-switch').click();
    await textInput(page, tool['label-comment']).fill('');
    await shows(output, 'ufw limit in proto tcp to any port 22');

    await textInput(page, tool['label-port-to-range']).fill('443');
    await textInput(page, tool['label-port']).fill('');
    await shows(output, 'Error: Missing port');
    await textInput(page, tool['label-port-to-range']).fill('');
    await textInput(page, tool['label-port']).fill('443');
    await shows(output, 'ufw limit in proto tcp to any port 443');
  });
});

test.describe('Network - nginx-formatter', () => {
  const tool = texts('nginx-formatter');

  test('formats nested nginx blocks with exact indentation and column alignment', async ({ page }) => {
    await page.goto('/nginx-formatter');
    const input = page.getByPlaceholder(tool['input-placeholder-paste-your-nginx-config-here'], { exact: true });
    const output = page.getByTestId('area-content');

    const messy = [
      '  server {',
      '  listen 80;',
      '    server_name example.com;',
      '  location /api/ {',
      '    proxy_pass http://localhost:8080/;',
      '  }',
      '}',
    ].join('\n');
    await input.fill(messy);
    await expect(output).toHaveText(
      [
        'server {',
        '    listen          80;',
        '    server_name     example.com;',
        '    location /api/ {',
        '        proxy_pass  http://localhost:8080/;',
        '    }',
        '}',
      ].join('\n'),
    );

    await input.fill('upstream backend{server 127.0.0.1:8080;}');
    await expect(output).toHaveText(['upstream backend {', '    server  127.0.0.1:8080', '}'].join('\n'));

    await input.fill('');
    await expect(output).toHaveText('');
  });
});

test.describe('Network - mttdl-calculator', () => {
  const tool = texts('mttdl-calculator');
  const raidSelect = (page: Page) => formItem(page, tool['label-raid-level']).locator('.n-select');
  const result = (page: Page, label: string) => formItem(page, label).locator('input');

  async function expectResults(page: Page, hours: string, years: string, probability: string) {
    await expect(result(page, tool['label-mttdl-hours'])).toHaveValue(hours);
    await expect(result(page, tool['label-mttdl-years'])).toHaveValue(years);
    await expect(result(page, tool['label-failure-probability'])).toHaveValue(probability);
  }

  test('computes hours, years and failure probability for every RAID level and input set', async ({ page }) => {
    await page.goto('/mttdl-calculator');

    for (const [optionKey, hours, years, probability] of [
      ['label-raid-0', '166666.67', '19.03', '23.1243%'],
      ['label-raid-1', '33333.33', '3.81', '73.1499%'],
      ['label-raid-5', '1388888888.89', '158548.96', '0.0032%'],
      ['label-raid-6', '347222222.22', '39637.24', '0.0126%'],
      ['label-raid-10', '333333.33', '38.05', '12.3212%'],
      ['label-raid-z1', '44135641530.77', '5038315.24', '0.0001%'],
      ['label-raid-z2', '11033910382.69', '1259578.81', '0.0004%'],
      ['label-raid-z3', '3677970127.56', '419859.60', '0.0012%'],
      ['label-raid-50', '2083333333.33', '237823.44', '0.0021%'],
    ] as const) {
      await chooseNSelect(raidSelect(page), tool[optionKey]);
      if (optionKey === 'label-raid-50') {
        await expect(page.locator('.n-alert')).toHaveText(tool['error-too-few-drives']
          .replace('{raidLevel}', tool['label-raid-50'])
          .replace('{minDrives}', '10'));
        continue;
      }
      await expectResults(page, hours, years, probability);
    }

    await setNumberField(page, tool['label-number-of-drives'], '10');
    await setNumberField(page, tool['label-drive-mtbf-hours'], '2000000');
    await setNumberField(page, tool['label-rebuild-time-hours'], '48');
    await setNumberField(page, tool['label-bit-error-rate-ber-in-1ex'], '-16');
    await setNumberField(page, tool['label-drive-capacity-tb'], '2');
    await setNumberField(page, tool['label-years-for-failure-probability'], '1');

    for (const [optionKey, hours, years, probability] of [
      ['label-raid-0', '200000.00', '22.83', '4.2883%'],
      ['label-raid-1', '22222.22', '2.54', '32.5963%'],
      ['label-raid-5', '925925925.93', '105699.31', '0.0009%'],
      ['label-raid-6', '115740740.74', '13212.41', '0.0076%'],
      ['label-raid-10', '400000.00', '45.66', '2.1677%'],
      ['label-raid-z1', '521713056899.10', '59556285.03', '0.0000%'],
      ['label-raid-z2', '65214132112.39', '7444535.63', '0.0000%'],
      ['label-raid-z3', '9316304587.48', '1063505.09', '0.0001%'],
      ['label-raid-50', '2083333333.33', '237823.44', '0.0004%'],
    ] as const) {
      await chooseNSelect(raidSelect(page), tool[optionKey]);
      await expectResults(page, hours, years, probability);
    }
  });
});

test.describe('Network - htaccess-generator', () => {
  const tool = texts('htaccess-generator');
  const input = (page: Page, label: string) => formItem(page, label).locator('input');
  const switchControl = (page: Page, label: string) => formItem(page, label).locator('.n-switch');

  async function addRow(list: Locator) {
    await list.getByRole('button').last().click();
  }

  test('generates every rewrite, cache, auth, hotlink, error, IP and directory block', async ({ page }) => {
    await page.goto('/htaccess-generator');
    const output = page.getByTestId('area-content');
    await shows(output, ['<Files .htaccess>', 'order allow,deny', 'deny from all', '</Files>'].join('\n'));

    await input(page, tool['label-domain-name']).fill('example.com');

    const redirects = page.locator('.n-dynamic-input').nth(0);
    await addRow(redirects);
    await redirects.getByPlaceholder(tool['placeholder-old-path'], { exact: true }).fill('/old');
    await redirects.getByPlaceholder(tool['placeholder-new-path'], { exact: true }).fill('/new');

    await input(page, tool['label-cache-extensions']).fill('js,css,png');
    const cacheDuration = formItem(page, tool['label-cache-duration']);
    const cacheNumber = cacheDuration.locator('.n-input-number input');
    await cacheNumber.fill('1');
    await cacheNumber.blur();
    const cacheUnit = cacheDuration.locator('.n-select');
    for (const [unitKey, maxAge] of [
      ['label-seconds', '1'],
      ['label-minutes', '60'],
      ['label-hours', '3600'],
      ['label-days', '86400'],
      ['label-weeks', '604800'],
      ['label-months', '2678400'],
    ] as const) {
      await chooseNSelect(cacheUnit, tool[unitKey]);
      await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain(
        `Header set Cache-Control "public, max-age=${maxAge}"`,
      );
    }
    await chooseNSelect(formItem(page, tool['label-cache-type']).locator('.n-select'), tool['label-private']);
    await switchControl(page, tool['label-must-revalidate']).click();

    await input(page, tool['label-path-to-protect']).fill('.env');
    await input(page, tool['label-htpasswd-file-path']).fill('/var/www/.htpasswd');

    await input(page, tool['label-referring-url']).fill('example.com');
    await input(page, tool['label-file-extension']).fill('jpg,png');
    await input(page, tool['label-no-hotlinking-image']).fill('/no-hotlink.png');

    const errorPages = page.locator('.n-dynamic-input').nth(1);
    await addRow(errorPages);
    await errorPages.getByPlaceholder(tool['placeholder-error-code'], { exact: true }).fill('404');
    await errorPages.getByPlaceholder(tool['placeholder-file-path'], { exact: true }).fill('/404.html');

    const ipRules = page.locator('.n-dynamic-input').nth(2);
    await addRow(ipRules);
    await chooseNSelect(ipRules.locator('.n-select').nth(0), tool['label-block']);
    await ipRules.getByPlaceholder(tool['placeholder-ip-address'], { exact: true }).last().fill('192.168.1.5');
    await addRow(ipRules);
    await ipRules.getByPlaceholder(tool['placeholder-ip-address'], { exact: true }).last().fill('10.0.0.0/8');

    await input(page, tool['label-default-directory-page']).fill('index.html');
    await switchControl(page, tool['label-prevent-directory-listing']).click();

    const expected = [
      'Options +FollowSymLinks',
      'RewriteEngine On',
      'RewriteCond %{HTTP_HOST} ^example.com[nc]',
      'RewriteRule ^(.*)$ https://www.example.com/$1 [R=301,nc]',
      '',
      'Redirect 301 /old /new',
      '<FilesMatch "\\.(js|css|png)$">',
      'Header set Cache-Control "private, proxy-revalidate, max-age=2678400"',
      '</FilesMatch>',
      '',
      '<Files ".env">',
      'AuthType Basic',
      'AuthName "Restricted"',
      'AuthUserFile /var/www/.htpasswd',
      'Require valid-user',
      '</Files>',
      '',
      'RewriteCond %{HTTP_REFERER} !^$',
      'RewriteCond %{HTTP_REFERER} !^https?://(www\\.)?example.com/.*$ [NC]',
      'RewriteRule \\.(jpg|png)$ /no-hotlink.png[R=302,L]',
      '',
      'ErrorDocument 404 /404.html',
      'Deny from 192.168.1.5',
      'Allow from 10.0.0.0/8',
      'DirectoryIndex index.html',
      '',
      'Options All -Indexes',
      '',
      '<Files .htaccess>',
      'order allow,deny',
      'deny from all',
      '</Files>',
    ].join('\n');
    await shows(output, expected);
    await expect
      .poll(async () => (await output.innerText()).replace(/\r/g, ''))
      .toContain('RewriteCond %{HTTP_REFERER} !^https?://(www\\.)?example.com/.*$ [NC]');

    await switchControl(page, tool['label-block-bots']).click();
    await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain('//Block bad bots');
    await expect
      .poll(async () => (await output.innerText()).replace(/\r/g, ''))
      .toContain('RewriteCond %{HTTP_USER_AGENT} ^BlackWidow [OR]');
    await expect.poll(async () => (await output.innerText()).replace(/\r/g, '')).toContain(
      'RewriteRule ^.* - [F,L]',
    );

    await switchControl(page, tool['label-block-bots']).click();
    await shows(output, expected);

    await switchControl(page, tool['label-prevent-viewing-of-htaccess-file']).click();
    await shows(output, expected.replace(/\n\n<Files \.htaccess>[\s\S]*$/, ''));
  });
});

test.describe('Network - logrotate-generator', () => {
  const tool = texts('logrotate-generator');
  const input = (page: Page, label: string) => formItem(page, label).locator('input');
  const switchControl = (page: Page, label: string) => formItem(page, label).locator('.n-switch');

  test('generates the default config and every option for the selected frequency', async ({ page }) => {
    await page.goto('/logrotate-generator');
    const output = page.getByTestId('area-content');

    const defaultExpected = [
      '/var/log/apache2/*.log {',
      '  rotate 1',
      '  weekly',
      '  minsize 10M',
      '  size 10M',
      '  create',
      '  nocopy',
      '  nocopytruncate',
      '  start 1',
      '  extension .log',
      '  nodateext',
      '  missingok',
      '  compress',
      '  compressext .gz',
      '  compresscmd gzip',
      '  compressoptions -9',
      '  uncompresscmd gunzip',
      '  olddir /path/foo/',
      '  noshred',
      '  shredcycles 1',
      '}',
    ].join('\n');
    await shows(output, defaultExpected);

    await input(page, tool['label-path']).fill('/var/log/nginx/*.log');
    const rotateCount = formItem(page, tool['label-rotate-count']).locator('.n-input-number input');
    await rotateCount.fill('5');
    await rotateCount.blur();
    const frequency = formItem(page, tool['label-frequency']).locator('.n-select');
    for (const option of ['daily', 'weekly', 'monthly', 'yearly']) {
      await chooseNSelect(frequency, option);
      await expect
        .poll(async () => (await output.innerText()).replace(/\r/g, '').split('\n')[2]?.trim())
        .toBe(option);
    }
    await chooseNSelect(frequency, 'monthly');

    await input(page, tool['label-min-size']).fill('');
    await input(page, tool['label-size']).fill('50M');
    await switchControl(page, tool['label-create-file']).click();
    await switchControl(page, tool['label-copy']).click();
    await switchControl(page, tool['label-copy-truncate']).click();
    const startNumber = formItem(page, tool['label-start-number']).locator('.n-input-number input');
    await startNumber.fill('3');
    await startNumber.blur();
    await input(page, tool['label-extension']).fill('');
    await switchControl(page, tool['label-date-ext']).click();
    await input(page, tool['label-date-format']).fill('-%Y%m%d%H');
    await switchControl(page, tool['label-missing-ok']).click();
    await switchControl(page, tool['label-compress']).click();
    await switchControl(page, tool['label-delay-compress']).click();
    await input(page, tool['label-compress-ext']).fill('.zst');
    await input(page, tool['label-compress-cmd']).fill('zstd');
    await input(page, tool['label-compress-options']).fill('-19');
    await input(page, tool['label-uncompress-cmd']).fill('unzstd');
    await input(page, tool['label-old-dir']).fill('');
    await input(page, tool['label-mail']).fill('admin@example.com');
    await switchControl(page, tool['label-mail-first']).click();
    await switchControl(page, tool['label-mail-last']).click();
    await switchControl(page, tool['label-shred']).click();
    const shredCycles = formItem(page, tool['label-shred-cycles']).locator('.n-input-number input');
    await shredCycles.fill('4');
    await shredCycles.blur();
    await input(page, tool['label-first-action']).fill('echo start');
    await input(page, tool['label-pre-rotate']).fill('systemctl reload nginx');
    await input(page, tool['label-post-rotate']).fill('echo done');
    await input(page, tool['label-last-action']).fill('echo end');

    await shows(
      output,
      [
        '/var/log/nginx/*.log {',
        '  rotate 5',
        '  monthly',
        '  size 50M',
        '  nocreate',
        '  copy',
        '  copytruncate',
        '  start 3',
        '  dateext',
        '  dateformat -%Y%m%d%H',
        '  nomissingok',
        '  nocompress',
        '  delaycompress',
        '  compressext .zst',
        '  compresscmd zstd',
        '  compressoptions -19',
        '  uncompresscmd unzstd',
        '  mail admin@example.com',
        '  mailfirst',
        '  maillast',
        '  shred',
        '  shredcycles 4',
        '  firstaction',
        'echo start',
        'endscript',
        '  prerotate',
        'systemctl reload nginx',
        'endscript',
        '  postrotate',
        'echo done',
        'endscript',
        '  lastaction',
        'echo end',
        'endscript',
        '}',
      ].join('\n'),
    );
  });
});