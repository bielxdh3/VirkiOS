import { type Page, expect, test } from '@playwright/test';

const input = (page: Page) => page.getByTestId('input');

async function readOutput(page: Page) {
  const locator = page.getByTestId('area-content');
  if ((await locator.count()) === 0) {
    return '';
  }
  return (await locator.first().innerText()).replace(/\r/g, '').trim();
}

async function expectOutput(page: Page, text: string) {
  await expect.poll(() => readOutput(page)).toBe(text);
}

test.describe('Tool - Nginx formatter', () => {
  test('formats the default configuration with aligned directives and indented blocks', async ({ page }) => {
    await page.goto('/nginx-formatter');

    await expect(input(page)).toHaveValue(/server \{\s*listen 80 default_server;/);
    await expectOutput(
      page,
      [
        'server {',
        '    listen                  80 default_server;',
        '    listen                  [::]:80 default_server;',
        '    root                    /var/www/html;',
        '    index                   index.html;',
        '    server_name             _;',
        '    location / {',
        '        try_files           $uri $uri/ =404;',
        '    }',
        '    location /api/ {',
        '        proxy_pass          http://localhost:8080/;',
        '        proxy_http_version  1.1;',
        '        proxy_set_header    Upgrade $http_upgrade;',
        '        proxy_set_header    Connection \'upgrade\';',
        '        proxy_set_header    Host $host;',
        '        proxy_cache_bypass  $http_upgrade;',
        '    }',
        '}',
      ].join('\n'),
    );
  });

  test('formats custom configs with quoted braces, inline blocks and comments', async ({ page }) => {
    await page.goto('/nginx-formatter');

    await input(page).fill(
      [
        '# edge proxy',
        'server { # frontend',
        'listen 8080;',
        'root /srv/www;',
        'location /api/ { proxy_pass http://api:8080; }',
        'return 200 "done {ok}"; # response',
        '} # server end',
      ].join('\n'),
    );

    await expectOutput(
      page,
      [
        '# edge proxy',
        'server { # frontend',
        '    listen          8080;',
        '    root            /srv/www;',
        '    location /api/ {',
        '        proxy_pass  http://api:8080;',
        '    }',
        '    return          200 "done {ok}"; # response',
        '} # server end',
      ].join('\n'),
    );
  });

  test('keeps hashes inside tokens instead of splitting directives into comments', async ({ page }) => {
    await page.goto('/nginx-formatter');

    await input(page).fill(
      ['server {', 'return 301 https://example.com/page#section;', 'location /a#b {', 'return 200 ok;', '}', '}'].join(
        '\n',
      ),
    );

    await expect(page.getByText('Provided Nginx config is not valid.', { exact: true })).toHaveCount(0);
    await expect.poll(() => readOutput(page)).toContain('https://example.com/page#section;');
    expect(await readOutput(page)).not.toContain('page #section');
    await expect.poll(() => readOutput(page)).toContain('location /a#b {');
  });

  test('shows a clear error and hides output for invalid configs, then recovers', async ({ page }) => {
    await page.goto('/nginx-formatter');
    const error = page.getByText('Provided Nginx config is not valid.', { exact: true });
    await expect(error).toHaveCount(0);

    for (const invalid of [
      'server {\nlisten 80;',
      'server {\n}\n}',
      'server {\nreturn 200 "unterminated;\n}',
    ]) {
      await input(page).fill(invalid);
      await expect(error).toBeVisible();
      await expectOutput(page, '');
    }

    await input(page).fill('server {\nlisten 80;\nroot /srv;\n}');
    await expect(error).toHaveCount(0);
    await expectOutput(
      page,
      ['server {', '    listen  80;', '    root    /srv;', '}'].join('\n'),
    );

    await input(page).fill('');
    await expect(error).toHaveCount(0);
    await expectOutput(page, '');
  });
});