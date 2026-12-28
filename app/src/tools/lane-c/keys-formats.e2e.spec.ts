import { generateKeyPairSync } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';

const shown = async (page: Page) => (await page.getByTestId('area-content').innerText()).trim();
const macs = async (page: Page) => (await page.getByTestId('ulids').innerText()).trim();

async function pick(page: Page, nth: number, option: string) {
  await page.locator('.n-select').nth(nth).click();
  await page.locator('.n-base-select-option:visible').getByText(option, { exact: true }).click();
  await expect(page.locator('.n-base-select-option:visible')).toHaveCount(0);
}

async function choose(page: Page, nth: number, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
}

// The OpenSSH line of an RSA public key, written here independently of the app's library.
function openSsh(jwk: { n?: string; e?: string }) {
  const part = (bytes: Buffer) => {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(bytes.length);
    return Buffer.concat([size, bytes]);
  };
  const positive = (b64: string) => {
    const bytes = Buffer.from(b64, 'base64url');
    return bytes[0] & 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes;
  };
  return `ssh-rsa ${Buffer.concat([part(Buffer.from('ssh-rsa')), part(positive(jwk.e!)), part(positive(jwk.n!))]).toString('base64')}`;
}

test('ssh-key-converter: converts an RSA public key between every format and refuses other text', async ({ page }) => {
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spki = publicKey.export({ type: 'spki', format: 'pem' }).toString().trim();
  const pkcs1 = publicKey.export({ type: 'pkcs1', format: 'pem' }).toString().trim();
  const ssh = openSsh(publicKey.export({ format: 'jwk' }));
  const body = ssh.split(' ')[1];
  const rfc4716 = ['---- BEGIN SSH2 PUBLIC KEY ----', 'Comment: "me@host"', ...body.match(/.{1,72}/g)!, '---- END SSH2 PUBLIC KEY ----'].join('\n');

  await page.goto('/ssh-key-converter');
  const input = page.locator('textarea').first();
  await input.fill(`${ssh} me@host`);
  await expect.poll(() => shown(page)).toBe(rfc4716);
  await pick(page, 1, 'PEM');
  await expect.poll(() => shown(page)).toBe(spki);
  await pick(page, 1, 'OpenSSH');
  await pick(page, 1, 'PKCS8');
  await expect.poll(() => shown(page)).toBe(spki);

  await pick(page, 1, 'OpenSSH');
  for (const key of [rfc4716, pkcs1, spki]) {
    await input.fill(key);
    await expect.poll(async () => (await shown(page)).split(' ').slice(0, 2).join(' ')).toBe(ssh);
  }

  await input.fill('hello');
  await expect(page.getByText('Cannot detect key format')).toBeVisible();
  await expect(page.getByTestId('area-content')).toBeHidden();
});

test('mac-address-generator: quantity, prefix, case, every separator and a bad prefix', async ({ page }) => {
  await page.goto('/mac-address-generator');
  const matches = (pattern: RegExp) => expect.poll(() => macs(page)).toMatch(pattern);
  await matches(/^64:16:7F(:[0-9A-F]{2}){3}$/);
  const amount = page.locator('.n-input-number input');
  await amount.fill('3');
  await amount.press('Enter');
  await matches(/^(64:16:7F(:[0-9A-F]{2}){3}\n){2}64:16:7F(:[0-9A-F]{2}){3}$/);
  await amount.fill('1');
  await amount.press('Enter');
  const prefix = page.getByPlaceholder('Set a prefix, e.g. 64:16:7F');
  await prefix.fill('aa-bb');
  await matches(/^AA:BB(:[0-9A-F]{2}){4}$/);
  await page.getByRole('button', { name: 'Lowercase', exact: true }).click();
  await matches(/^aa:bb(:[0-9a-f]{2}){4}$/);
  await page.getByRole('button', { name: '-', exact: true }).click();
  await matches(/^aa-bb(-[0-9a-f]{2}){4}$/);
  await page.getByRole('button', { name: '.', exact: true }).click();
  await matches(/^aa\.bb(\.[0-9a-f]{2}){4}$/);
  await page.getByRole('button', { name: 'None', exact: true }).click();
  await matches(/^aabb[0-9a-f]{8}$/);
  await prefix.fill('zz');
  await expect(page.getByText('Invalid partial MAC address')).toBeVisible();
  await expect.poll(() => macs(page)).toBe('');
});

test('markdown-format-converter: writes each target dialect and reads Slack and Jira', async ({ page }) => {
  await page.goto('/markdown-format-converter');
  const input = page.getByPlaceholder(/markdown/i).first();
  const output = (text: string) => expect.poll(() => shown(page)).toBe(text);
  await input.fill('**bold** _it_ ~~gone~~ [G](https://g.co)');
  await output('*bold* _it_ ~gone~ <https://g.co|G>');
  await choose(page, 1, 'Jira');
  await output('*bold* _it_ -gone- [G|https://g.co]');
  await input.fill('**bold**');
  for (const [target, text] of [['Discord', '**bold**'], ['GitHub', '**bold**'], ['StackOverflow', '**bold**'], ['Obsidian', '**bold**'], ['Logseq', '- **bold**']]) {
    await choose(page, 1, target);
    await output(text);
  }
  await choose(page, 1, 'GitHub');
  await choose(page, 0, 'Slack');
  await input.fill('*bold* <https://g.co|G>');
  await output('**bold** [G](https://g.co)');
  await choose(page, 0, 'Jira');
  await input.fill('h2. Title');
  await output('## Title');
});

test('disk calculators name the terabyte in Portuguese', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('locale', 'pt'));
  await page.goto('/raid-calculator');
  await page.locator('.c-select-input').first().click();
  await expect(page.locator('.c-select-dropdown-option:visible').getByText('TB', { exact: true })).toBeVisible();
  // The HDD labels are read once, so open it in the app, after Portuguese has loaded.
  await page.evaluate(() => {
    history.pushState({}, '', '/hdd-calculator');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.locator('.hdd-calculator .n-form-item-label').getByText('TB', { exact: true })).toBeVisible();
});
