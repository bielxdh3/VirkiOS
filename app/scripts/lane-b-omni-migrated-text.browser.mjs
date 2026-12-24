import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '@playwright/test';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const timeout = 60_000;

async function withTool(route, nativePath, action) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
  await context.addInitScript(() => localStorage.setItem('locale', 'en'));
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  try {
    const response = await page.goto(`${baseUrl}${route}`, {
      waitUntil: 'domcontentloaded',
      timeout,
    });
    assert.equal(response?.status(), 200, `${route} should load successfully`);
    await page.waitForFunction((path) => location.pathname === path, nativePath, { timeout });
    await page.locator('[data-test="input"] textarea').waitFor({ state: 'visible', timeout });
    await action(page);
    assert.deepEqual(pageErrors, [], `${nativePath} should finish without uncaught browser errors`);
  } finally {
    try {
      await context.close();
    } finally {
      await browser.close();
    }
  }
}

async function setOption(page, index, value, control = 'input') {
  const field = page.locator('.vk-form .vk-field').nth(index);
  const target = control === 'textarea' ? field.locator('textarea') : field.locator('input').first();
  await target.fill(value);
}

async function toggleOption(page, index) {
  await page.locator('.vk-form .vk-field').nth(index).getByRole('switch').click();
}

async function runText(page, input, expected) {
  await page.locator('[data-test="input"] textarea').fill(input);
  await page.locator('[data-test="run"]').click();
  const output = page.locator('[data-test="output"] textarea');
  await output.waitFor({ state: 'visible', timeout });
  await page.waitForFunction((wanted) => {
    const box = document.querySelector('[data-test="output"]');
    const field = box?.querySelector('textarea');
    return Boolean(box && field && !box.classList.contains('vk-text-old') && field.value === wanted);
  }, expected, { timeout });
  assert.equal(await output.inputValue(), expected, 'the native tool should show the exact expected text');
}

test('OmniTools reverse alias runs all multiline, empty-line, and trim options through the UI', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/reverse', '/reverse-text', async (page) => {
    await runText(page, '  abc  \n  \n def \n', '  cba  \n  \n fed \n');

    await toggleOption(page, 1);
    await runText(page, '  abc  \n  \n def \n', '  cba  \n  \n fed ');

    await toggleOption(page, 2);
    await runText(page, '  abc  \n  \n def \n', 'cba\n\nfed');

    await toggleOption(page, 0);
    await runText(page, 'abc\n\ndef', 'fed\n\ncba');

    await runText(page, '   \n', '');
  });
});

test('OmniTools ROT13 alias returns and reverses the exact known encoding', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/rot13', '/rot13', async (page) => {
    await runText(page, 'Ola Virki', 'Byn Ivevx');
    await runText(page, 'Byn Ivevx', 'Ola Virki');
  });
});

test('OmniTools repeat alias honors the repetition count and delimiter, including zero repetitions', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/repeat', '/repeat-text', async (page) => {
    await setOption(page, 0, '3');
    await setOption(page, 1, '-');
    await runText(page, 'xy', 'xy-xy-xy');

    await setOption(page, 0, '0');
    await runText(page, 'xy', '');

    await runText(page, '   ', '');
  });
});

test('OmniTools palindrome alias honors the last-character and multiline options', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/create-palindrome', '/create-palindrome', async (page) => {
    await runText(page, 'abc', 'abccba');

    await toggleOption(page, 0);
    await runText(page, 'abc', 'abcba');

    await toggleOption(page, 1);
    await runText(page, 'abc\ndef', 'abcba\ndefed');

    await runText(page, '   ', '');
  });
});

test('OmniTools email extractor alias keeps or removes duplicate addresses using its UI option', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/email-extractor', '/email-extractor', async (page) => {
    const input = 'First a@example.test, again a@example.test, and b@example.test.';
    await runText(page, input, 'a@example.test\nb@example.test');

    await toggleOption(page, 0);
    await runText(page, input, 'a@example.test\na@example.test\nb@example.test');

    await runText(page, 'there is no address here', '');
  });
});

test('OmniTools censor alias honors every replacement option and rejects an alphanumeric censor symbol', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/censor', '/censor-words', async (page) => {
    await setOption(page, 0, 'secret', 'textarea');
    await setOption(page, 2, '#');
    await setOption(page, 4, 'MASKED');
    await runText(page, 'Hello secret, SECRET!', 'Hello ######, ######!');

    await toggleOption(page, 3);
    await runText(page, 'Hello secret, SECRET!', 'Hello #, #!');

    await toggleOption(page, 1);
    await runText(page, 'Hello secret, SECRET!', 'Hello MASKED, MASKED!');

    await toggleOption(page, 1);
    await setOption(page, 2, 'x');
    await page.locator('[data-test="input"] textarea').fill('Hello secret!');
    await page.locator('[data-test="run"]').click();
    await page.waitForFunction(() => Boolean(document.querySelector('[data-test="run-alert"]')?.textContent?.trim()), undefined, { timeout });
    assert.equal(await page.locator('[data-test="output"]').count(), 0, 'invalid censor symbols should not produce a successful output');
    assert.match(await page.locator('[data-test="run-alert"]').innerText(), /symbol|censor/i, 'the UI should explain the invalid symbol');
  });
});
