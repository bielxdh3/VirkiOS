import { readFile } from 'node:fs/promises';
import { type Locator, type Page, expect, test } from '@playwright/test';

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) }).first();
const output = (page: Page) => card(page, 'Generated .htaccess file').getByTestId('area-content');
const generatedCard = (page: Page) => card(page, 'Generated .htaccess file');
const alert = (page: Page) => page.locator('.c-alert');

async function outputText(page: Page) {
  return ((await output(page).innerText()) ?? '').replace(/\r\n/g, '\n').trim();
}

async function chooseNSelect(page: Page, trigger: Locator, option: string) {
  await trigger.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(trigger).toContainText(option);
}

async function setSwitch(page: Page, label: string, checked: boolean) {
  const control = formItem(page, label).locator('.n-switch');
  if ((await control.getAttribute('aria-checked')) !== String(checked)) {
    await control.click();
  }
  await expect(control).toHaveAttribute('aria-checked', String(checked));
}

async function setDuration(page: Page, value: string) {
  const input = formItem(page, 'Cache Duration').locator('.n-input-number input');
  await input.fill(value);
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function addPairRow(list: Locator) {
  const rows = list.locator('.n-dynamic-input-item');
  const currentCount = await rows.count();
  if (currentCount === 0) {
    await list.getByRole('button').click();
  } else {
    await rows.nth(0).locator('.n-dynamic-input-item__action button').nth(1).click();
  }
  await expect(rows).toHaveCount(currentCount + 1);
  return rows.nth(currentCount);
}

test.describe('Tool - HTAccess generator', () => {
  test('generates every section, option and dynamic rule and downloads the exact .htaccess file', async ({ page }) => {
    await page.goto('/htaccess-generator');
    await expect(page).toHaveTitle('HTAccess generator - Virki OS');

    await page.getByPlaceholder('example.com', { exact: true }).fill('example.test');
    await page.getByPlaceholder('js, css, png', { exact: true }).fill(' .css, js , , .png ');
    await setDuration(page, '2');
    await chooseNSelect(page, formItem(page, 'Cache Duration').locator('.n-base-selection'), 'Weeks');
    await chooseNSelect(page, formItem(page, 'Cache Type:').locator('.n-base-selection'), 'Private');
    await setSwitch(page, 'Must Revalidate', true);

    await page.getByPlaceholder('Path to protect', { exact: true }).fill('private.txt');
    await page.getByPlaceholder('.htpasswd file path', { exact: true }).fill('/home/example/.htpasswd');
    await page.getByPlaceholder('The domain that is hotlinking to you.', { exact: true }).fill('bad.example');
    await page.getByPlaceholder('Extensions', { exact: true }).fill('.jpg, png , jpeg');
    await page.getByPlaceholder('Href', { exact: true }).fill('/no-hotlink.png');

    const redirectList = card(page, '301 Redirect File or Directory').locator('.n-dynamic-input');
    const firstRedirect = await addPairRow(redirectList);
    await firstRedirect.getByPlaceholder('Old Path', { exact: true }).fill('/old');
    await firstRedirect.getByPlaceholder('New Path', { exact: true }).fill('/new');
    const secondRedirect = await addPairRow(redirectList);
    await secondRedirect.getByPlaceholder('Old Path', { exact: true }).fill('/docs');
    await secondRedirect.getByPlaceholder('New Path', { exact: true }).fill('https://docs.example.test');

    const errorList = card(page, 'Custom Error Pages').locator('.n-dynamic-input');
    const firstError = await addPairRow(errorList);
    await firstError.getByPlaceholder('Error Code', { exact: true }).fill('404');
    await firstError.getByPlaceholder('File Path', { exact: true }).fill('/404.html');
    const secondError = await addPairRow(errorList);
    await secondError.getByPlaceholder('Error Code', { exact: true }).fill('500');
    await secondError.getByPlaceholder('File Path', { exact: true }).fill('/500.html');

    const ipList = card(page, 'Block or Allow IP addresses').locator('.n-dynamic-input');
    const firstIp = await addPairRow(ipList);
    await expect(firstIp.locator('.n-base-selection')).toContainText('Allow');
    await firstIp.getByPlaceholder('IP Address', { exact: true }).fill('192.0.2.10');
    const secondIp = await addPairRow(ipList);
    await chooseNSelect(page, secondIp.locator('.n-base-selection'), 'Block');
    await secondIp.getByPlaceholder('IP Address', { exact: true }).fill('198.51.100.7');

    await page.getByPlaceholder('Default Directory Page', { exact: true }).fill('index.html');
    await setSwitch(page, 'Prevent Directory Listing', true);
    await setSwitch(page, 'Block Bots', true);
    await setSwitch(page, 'Prevent viewing of .htaccess file', true);

    const text = await outputText(page);
    const lines = text.split('\n');
    const botStart = lines.indexOf('# Block bad bots');
    const botRule = lines.indexOf('RewriteRule ^.* - [F,L]', botStart);
    expect(botStart).toBeGreaterThan(0);
    expect(botRule).toBeGreaterThan(botStart);
    expect(lines.slice(botStart, botRule + 1)).toHaveLength(78);
    expect(lines[botStart + 1]).toBe('RewriteCond %{HTTP_USER_AGENT} ^BlackWidow [OR]');
    expect(lines[botRule - 1]).toBe('RewriteCond %{HTTP_USER_AGENT} ^Zeus');
    expect(lines.filter(line => line === 'RewriteEngine On')).toEqual(['RewriteEngine On']);
    expect(text).not.toContain('//Block bad bots');

    expect(lines.slice(0, botStart).join('\n')).toBe(
      [
        'Options +FollowSymLinks',
        'RewriteEngine On',
        'RewriteCond %{HTTP_HOST} ^example.test[nc]',
        'RewriteRule ^(.*)$ https://www.example.test/$1 [R=301,nc]',
        '',
        'Redirect 301 /old /new',
        'Redirect 301 /docs https://docs.example.test',
        '<FilesMatch "\\.(css|js|png)$">',
        'Header set Cache-Control "private, proxy-revalidate, max-age=1209600"',
        '</FilesMatch>',
        '',
        '<Files "private.txt">',
        'AuthType Basic',
        'AuthName "Restricted"',
        'AuthUserFile /home/example/.htpasswd',
        'Require valid-user',
        '</Files>',
        '',
        'RewriteCond %{HTTP_REFERER} !^$',
        'RewriteCond %{HTTP_REFERER} !^https?://(www\\.)?bad.example/.*$ [NC]',
        'RewriteRule \\.(jpg|png|jpeg)$ /no-hotlink.png [R=302,L]',
        '',
        'ErrorDocument 404 /404.html',
        'ErrorDocument 500 /500.html',
        'Allow from 192.0.2.10',
        'Deny from 198.51.100.7',
      ].join('\n'),
    );
    expect(lines.slice(botRule + 1).join('\n')).toBe(
      [
        '',
        'DirectoryIndex index.html',
        '',
        'Options All -Indexes',
        '',
        '<Files .htaccess>',
        'order allow,deny',
        'deny from all',
        '</Files>',
      ].join('\n'),
    );

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      generatedCard(page).getByRole('button', { name: 'Download', exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('.htaccess');
    const downloaded = await readFile((await download.path())!, 'utf8');
    expect(downloaded.replace(/\r\n/g, '\n').trim()).toBe(text);
  });

  test('applies every cache duration unit, toggles flags and only emits hotlink rules when complete', async ({ page }) => {
    await page.goto('/htaccess-generator');
    await expect(alert(page)).toHaveCount(0);
    expect(await outputText(page)).toBe(
      ['<Files .htaccess>', 'order allow,deny', 'deny from all', '</Files>'].join('\n'),
    );

    const cacheExtensions = page.getByPlaceholder('js, css, png', { exact: true });
    await cacheExtensions.fill('.css');
    await expect.poll(() => outputText(page)).toContain(
      'Header set Cache-Control "public, max-age=3600"',
    );

    await setDuration(page, '1');
    const durationSelect = formItem(page, 'Cache Duration').locator('.n-base-selection');
    for (const [label, seconds] of [
      ['Seconds', '1'],
      ['Minutes', '60'],
      ['Hours', '3600'],
      ['Days', '86400'],
      ['Weeks', '604800'],
      ['Months', '2678400'],
    ] as const) {
      await chooseNSelect(page, durationSelect, label);
      await expect.poll(() => outputText(page)).toContain(`max-age=${seconds}"`);
    }

    const cacheTypeSelect = formItem(page, 'Cache Type:').locator('.n-base-selection');
    await expect.poll(() => outputText(page)).toContain('"public, max-age=2678400"');
    await chooseNSelect(page, cacheTypeSelect, 'Private');
    await expect.poll(() => outputText(page)).toContain('"private, max-age=2678400"');
    await setSwitch(page, 'Must Revalidate', true);
    await expect.poll(() => outputText(page)).toContain('"private, proxy-revalidate, max-age=2678400"');
    await chooseNSelect(page, cacheTypeSelect, 'Public');
    await expect.poll(() => outputText(page)).toContain('"public, proxy-revalidate, max-age=2678400"');
    await setSwitch(page, 'Must Revalidate', false);
    await expect.poll(() => outputText(page)).toContain('"public, max-age=2678400"');

    await cacheExtensions.fill(' .css, js , , .png ');
    await expect.poll(() => outputText(page)).toContain('<FilesMatch "\\.(css|js|png)$">');
    await cacheExtensions.fill(' , . , , ');
    await expect.poll(() => outputText(page)).not.toContain('<FilesMatch');
    await cacheExtensions.fill('.css');

    const referrer = page.getByPlaceholder('The domain that is hotlinking to you.', { exact: true });
    const hotlinkExtensions = page.getByPlaceholder('Extensions', { exact: true });
    const href = page.getByPlaceholder('Href', { exact: true });
    await referrer.fill('bad.example');
    await hotlinkExtensions.fill('.jpg, png');
    await expect.poll(() => outputText(page)).not.toContain('HTTP_REFERER');
    await expect.poll(() => outputText(page)).not.toContain('RewriteEngine On');
    await href.fill('/image.png');
    await expect.poll(() => outputText(page)).toContain('RewriteEngine On');
    await expect.poll(() => outputText(page)).toContain('RewriteRule \\.(jpg|png)$ /image.png [R=302,L]');
    await hotlinkExtensions.fill('.jpg, png, .gif');
    await expect.poll(() => outputText(page)).toContain('RewriteRule \\.(jpg|png|gif)$ /image.png [R=302,L]');
    await hotlinkExtensions.fill('');
    await expect.poll(() => outputText(page)).not.toContain('HTTP_REFERER');
    await expect.poll(() => outputText(page)).not.toContain('RewriteEngine On');
    await hotlinkExtensions.fill('.png');
    await expect.poll(() => outputText(page)).toContain('RewriteRule \\.(png)$ /image.png [R=302,L]');
    await referrer.fill('');
    await expect.poll(() => outputText(page)).not.toContain('HTTP_REFERER');
    await referrer.fill('bad.example');
    await href.fill('');
    await expect.poll(() => outputText(page)).not.toContain('HTTP_REFERER');
    await href.fill('/image.png');
    await expect.poll(() => outputText(page)).toContain('HTTP_REFERER');
    await referrer.fill('');
    await hotlinkExtensions.fill('');
    await href.fill('');
    await expect.poll(() => outputText(page)).not.toContain('HTTP_REFERER');
    await expect.poll(() => outputText(page)).not.toContain('RewriteEngine On');

    await setSwitch(page, 'Block Bots', true);
    await expect.poll(() => outputText(page)).toContain('# Block bad bots');
    await expect.poll(() => outputText(page)).not.toContain('//Block bad bots');
    expect((await outputText(page)).split('\n').filter(line => line === 'RewriteEngine On')).toEqual([
      'RewriteEngine On',
    ]);
    await setSwitch(page, 'Block Bots', false);
    await expect.poll(() => outputText(page)).not.toContain('# Block bad bots');
    await expect.poll(() => outputText(page)).not.toContain('RewriteEngine On');

    await page.getByPlaceholder('Default Directory Page', { exact: true }).fill('home.html');
    await expect.poll(() => outputText(page)).toContain('DirectoryIndex home.html');
    await page.getByPlaceholder('Default Directory Page', { exact: true }).fill('');
    await expect.poll(() => outputText(page)).not.toContain('DirectoryIndex');

    await setSwitch(page, 'Prevent Directory Listing', true);
    await expect.poll(() => outputText(page)).toContain('Options All -Indexes');
    await setSwitch(page, 'Prevent Directory Listing', false);
    await expect.poll(() => outputText(page)).not.toContain('Options All -Indexes');

    await setSwitch(page, 'Prevent viewing of .htaccess file', false);
    await expect.poll(() => outputText(page)).not.toContain('<Files .htaccess>');
    await setSwitch(page, 'Prevent viewing of .htaccess file', true);
    await expect.poll(() => outputText(page)).toContain('<Files .htaccess>');
  });

  test('shows clear validation errors and hides the result for invalid domains and cache durations', async ({ page }) => {
    await page.goto('/htaccess-generator');
    const domain = page.getByPlaceholder('example.com', { exact: true });
    const cacheExtensions = page.getByPlaceholder('js, css, png', { exact: true });
    await expect(alert(page)).toHaveCount(0);
    await expect(output(page)).toBeVisible();

    for (const invalidDomain of ['https://example.test', 'www.example.test', 'example.test/path', 'bad domain']) {
      await domain.fill(invalidDomain);
      await expect(alert(page)).toHaveText(
        'Enter a valid domain name without protocol, path or leading www.',
      );
      await expect(generatedCard(page)).toHaveCount(0);
      await expect(output(page)).toHaveCount(0);
    }
    await expect(generatedCard(page).getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);

    await domain.fill('example.test');
    await expect(alert(page)).toHaveCount(0);
    await expect(output(page)).toBeVisible();

    await cacheExtensions.fill('.css');
    await setDuration(page, '-5');
    await expect(alert(page)).toHaveText('Enter a cache duration greater than zero seconds.');
    await expect(generatedCard(page)).toHaveCount(0);
    await setDuration(page, '0');
    await expect(alert(page)).toHaveText('Enter a cache duration greater than zero seconds.');
    await setDuration(page, '3600');
    await expect(alert(page)).toHaveCount(0);
    await expect.poll(() => outputText(page)).toContain('max-age=216000');

    await domain.fill('https://example.test');
    await setDuration(page, '0');
    await expect(alert(page)).toContainText(
      'Enter a valid domain name without protocol, path or leading www.',
    );
    await expect(alert(page)).toContainText('Enter a cache duration greater than zero seconds.');
    await expect(generatedCard(page)).toHaveCount(0);
    await domain.fill('example.test');
    await expect(alert(page)).toHaveText('Enter a cache duration greater than zero seconds.');
    await setDuration(page, '1');
    await expect(alert(page)).toHaveCount(0);
    await expect(generatedCard(page)).toBeVisible();
    await expect.poll(() => outputText(page)).toContain('max-age=60');

    await cacheExtensions.fill(' , . , , ');
    await setDuration(page, '0');
    await expect(alert(page)).toHaveCount(0);
    await expect.poll(() => outputText(page)).not.toContain('<FilesMatch');
  });
});