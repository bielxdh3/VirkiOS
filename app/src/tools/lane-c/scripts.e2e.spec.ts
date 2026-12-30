import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { type Page, expect, test } from '@playwright/test';
import md5 from 'apache-md5';
import { compareSync } from 'bcryptjs';
import { encrypt } from 'unixcrypt-browser';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const shown = (page: Page) => page.getByTestId('area-content').innerText();

async function choose(page: Page, option: string) {
  await page.locator('.c-select-input').click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
}

// Runs what the obfuscator wrote and returns what it printed.
function printed(code: string) {
  const lines: string[] = [];
  runInNewContext(code, { atob, console: { log: (line: string) => lines.push(line) } });
  return lines;
}

test('htpasswd-generator: a verifiable entry for every method, and a reason when MD5 cannot', async ({ page }) => {
  const tool = texts('htpasswd-generator');
  await page.goto('/htpasswd-generator');
  await expect.poll(() => shown(page)).toBe('# username and password must not be empty');
  await page.getByPlaceholder(tool['placeholder-your-username']).fill('ana');
  const password = page.getByPlaceholder(tool['placeholder-your-password']);
  await password.fill('secret');
  const hash = async (pattern: RegExp) => {
    await expect.poll(() => shown(page)).toMatch(pattern);
    return (await shown(page)).slice('ana:'.length);
  };
  expect(compareSync('secret', await hash(/^ana:\$2[aby]\$10\$.{53}$/))).toBe(true);
  for (const [label, pattern] of [['label-md5', /^ana:\$1\$[^$]{8}\$.{22}$/], ['label-apache-md5-apr1', /^ana:\$apr1\$[^$]{8}\$.{22}$/]] as const) {
    await choose(page, tool[label]);
    const entry = await hash(pattern);
    expect(md5('secret', entry)).toBe(entry);
  }
  for (const [label, pattern] of [['label-sha256', /^ana:\$5\$[^$]{8}\$.{43}$/], ['label-sha512', /^ana:\$6\$[^$]{16}\$.{86}$/]] as const) {
    await choose(page, tool[label]);
    const entry = await hash(pattern);
    expect(encrypt('secret', entry.slice(0, entry.lastIndexOf('$')))).toBe(entry);
  }
  await choose(page, tool['label-md5']);
  await password.fill('sé');
  await expect(page.getByText('MD5 does not currently support non ASCII characters')).toBeVisible();
});

test('javascript-obfuscator: every method writes code that still prints the same text', async ({ page }) => {
  const tool = texts('javascript-obfuscator');
  await page.goto('/javascript-obfuscator');
  const input = page.locator('textarea').first();
  await input.fill('console.log(\'é\');');
  await expect.poll(() => shown(page)).toContain('atob(');
  expect(printed(await shown(page))).toEqual(['é']);
  for (const label of ['label-rot-13', 'label-obfuscator-io']) {
    const before = await shown(page);
    await choose(page, tool[label]);
    await expect.poll(() => shown(page)).not.toBe(before);
    expect(printed(await shown(page))).toEqual(['é']);
  }
  await choose(page, tool['label-rot-13']);
  await input.fill('console.log(\'</script>\');');
  await expect.poll(() => shown(page)).toContain('fpevcg');
  expect(await shown(page)).not.toContain('</');
  expect(printed(await shown(page))).toEqual(['</script>']);
  // Only the obfuscator parses the code, so only it can refuse it.
  await choose(page, tool['label-obfuscator-io']);
  await input.fill('function (');
  await expect.poll(() => shown(page)).toContain('ERROR');
});

test('sensitive-data-masker: hides the sample secrets and the custom patterns', async ({ page }) => {
  const tool = texts('sensitive-data-masker');
  await page.goto('/sensitive-data-masker');
  const lines = [
    '{',
    '  email: \'jo****************om\',',
    '  creditCard: \'12***************76\',',
    '  id: \'3f********************************7b\',',
    '  name: \'John\',',
    '  surname: \'Doe\',',
    '  phone: \'+3***********67\',',
    '  url: \'tr***********om\',',
    '  ip4: \'83*******56\',',
    '  ip6: \'20*************************01\',',
    '  mac: \'3D*************4F\',',
    `  token: 'ey${'*'.repeat(161)}b8',`,
    '}',
  ];
  await expect.poll(() => shown(page)).toBe(lines.join('\n'));
  await page.getByPlaceholder(tool['placeholder-your-custom-cleaning-regex-es']).fill('John\nDoe');
  await expect.poll(() => shown(page)).toBe(lines.join('\n').replace('\'John\'', '\'****\'').replace('\'Doe\'', '\'***\''));
});

test('cli-command-editor: writes the edited values into the command', async ({ page }) => {
  await page.goto('/cli-command-editor');
  await page.getByPlaceholder(en.tools['cli-command-editor'].placeholder).fill('aws elb describe --name old --debug');
  await expect(page.getByText('aws elb describe --name old --debug', { exact: true })).toBeVisible();
  await page.getByPlaceholder('--name').fill('new');
  await expect(page.getByText('aws elb describe --name new --debug', { exact: true })).toBeVisible();
});
