import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

test('markdown-to-text: strips the markup', async ({ page }) => {
  const tool = texts('markdown-to-text');
  await page.goto('/markdown-to-text');
  await page.getByPlaceholder(tool['placeholder-enter-your-markdown-here']).fill('# Title\n\nSome **bold** and a [link](https://example.com).');
  await expect.poll(() => page.getByTestId('area-content').innerText()).toBe('Title\n\nSome bold and a link.');
});

test('sharepoint-decoder: rebuilds the document address and rejects other links', async ({ page }) => {
  const tool = texts('sharepoint-decoder');
  await page.goto('/sharepoint-decoder');
  const input = page.getByPlaceholder(tool['placeholder-your-input-sharepoint-url']);
  const output = page.getByTestId('area-content');
  await input.fill('https://contoso.sharepoint.com/sites/a/Forms/AllItems.aspx?id=%2Fsites%2Fa%2FShared%20Documents%2Ffile.txt');
  await expect(output).toHaveText('https://contoso.sharepoint.com/sites/a/Shared Documents/file.txt');
  for (const link of ['https://example.com/a?id=1', 'https://contoso.sharepoint.com/sites/a']) {
    await input.fill(link);
    await expect(output).toHaveText('Error: Invalid SharePoint URL provided');
  }
});

test('docker-compose-to-env-file: moves whole values out and reports bad YAML', async ({ page }) => {
  const tool = texts('docker-compose-to-env-file');
  await page.goto('/docker-compose-to-env-file');
  const input = page.getByPlaceholder(tool['placeholder-paste-your-docker-compose-yaml-here']);
  const output = page.getByTestId('area-content');
  await input.fill('services:\n  web:\n    environment:\n      - DATABASE_URL=postgres://db/app?sslmode=require\n');
  await expect(output.first()).toContainText('DATABASE_URL=postgres://db/app?sslmode=require');
  // eslint-disable-next-line no-template-curly-in-string
  await expect(output.nth(1)).toContainText('DATABASE_URL=${DATABASE_URL}');
  await input.fill('services: [');
  await expect(page.getByText(/Flow sequence/)).toBeVisible();
});

test('django-secret-generator: draws keys of 50 to 60 characters', async ({ page }) => {
  const tool = texts('django-secret-generator');
  await page.goto('/django-secret-generator');
  const key = page.locator('.token-display input');
  await expect(key).toHaveValue(/^[a-z0-9!@#$%^&*(\-_=+)]{50,60}$/);
  const first = await key.inputValue();
  await page.getByRole('button', { name: tool['tag-regenerate'], exact: true }).click();
  await expect(key).not.toHaveValue(first);
});

test('ulid-generator: draws the asked amount as lines or JSON', async ({ page }) => {
  const tool = texts('ulid-generator');
  await page.goto('/ulid-generator');
  const amount = page.locator('.n-input-number input');
  const output = page.getByTestId('ulids');
  await amount.fill('3');
  await amount.press('Enter');
  await expect.poll(async () => (await output.innerText()).trim().split('\n').filter(line => ULID.test(line)).length).toBe(3);
  await page.getByText(tool['label-json'], { exact: true }).click();
  await expect.poll(async () => {
    const list: string[] = JSON.parse(await output.innerText());
    return list.filter(id => ULID.test(id)).length;
  }).toBe(3);
});

test('coin-flipper: lands on both sides', async ({ page }) => {
  const tool = texts('coin-flipper');
  await page.goto('/coin-flipper');
  const flip = page.getByRole('button', { name: tool['tag-re-flip'], exact: true });
  const seen = new Set<string>();
  // Forty fair flips all landing alike happens once in half a trillion runs.
  // The coin changes through a transition, so each flip is given time to show.
  await expect.poll(async () => {
    await flip.click();
    seen.add((await page.locator('.rounded-full, [rounded-full]').last().innerText()).trim());
    return [...seen].sort();
  }, { intervals: [700] }).toEqual(['Heads', 'Tails']);
});

test('bip39-generator: derives the known English mnemonic and round-trips all ten languages', async ({ page }) => {
  const tool = texts('bip39-generator');
  const entropyValue = '00000000000000000000000000000000';
  const englishMnemonic = `${Array(11).fill('abandon').join(' ')} about`;
  const languages = [
    'English',
    'Chinese simplified',
    'Chinese traditional',
    'Czech',
    'French',
    'Italian',
    'Japanese',
    'Korean',
    'Portuguese',
    'Spanish',
  ];

  await page.goto('/bip39-generator');
  const entropy = page.getByRole('textbox', { name: tool['label-entropy-seed'], exact: true });
  const mnemonic = page.getByRole('textbox', { name: tool['label-passphrase-mnemonic'], exact: true });
  await entropy.fill(entropyValue);
  await expect(mnemonic).toHaveValue(englishMnemonic);

  for (const language of languages) {
    await page.locator('.c-select-input:visible').click();
    await page.locator('.c-select-dropdown-option:visible').getByText(language, { exact: true }).click();
    const generated = await mnemonic.inputValue();
    expect(generated.split(/\s+/u)).toHaveLength(12);
    await mnemonic.fill(generated);
    await expect(entropy).toHaveValue(entropyValue);
  }

  await entropy.fill('z'.repeat(32));
  await expect(page.getByText(tool['message-entropy-should-be-an-hexadecimal-string'], { exact: true })).toBeVisible();
  await mnemonic.fill('not a valid mnemonic');
  await expect(page.getByText(tool['message-invalid-mnemonic'], { exact: true })).toBeVisible();
});
