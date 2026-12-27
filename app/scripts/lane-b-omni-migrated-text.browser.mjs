import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '@playwright/test';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const timeout = 60_000;

async function withTool(route, nativePath, action, pageInit, contextOptions = {}) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', ...contextOptions });
  await context.addInitScript(() => localStorage.setItem('locale', 'en'));
  if (pageInit) await context.addInitScript(pageInit);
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
    // Generator tools have no input box: their options form is what shows they are ready.
    await page.locator('[data-test="input"] textarea, .vk-form').first().waitFor({ state: 'visible', timeout });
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

async function selectFieldOption(page, fieldIndexOrLabel, optionIndex) {
  const combobox = typeof fieldIndexOrLabel === 'number'
    ? page.locator('.vk-form .vk-field').nth(fieldIndexOrLabel).getByRole('combobox')
    : page.getByRole('combobox', { name: fieldIndexOrLabel, exact: true });
  await combobox.click();
  const listId = await combobox.getAttribute('aria-controls');
  assert.ok(listId, 'the selected format control should expose its open option list');
  await page.locator(`#${listId} [role="option"]:visible`).nth(optionIndex).click();
}

async function selectSegment(page, fieldIndex, optionIndex) {
  await page.locator('.vk-form .vk-field').nth(fieldIndex).getByRole('radio').nth(optionIndex).click();
}

async function runText(page, input, expected) {
  const actual = await runTextRead(page, input, expected);
  assert.equal(actual, expected, 'the native tool should show the exact expected text');
  return actual;
}

async function runTextRead(page, input, expected) {
  const output = page.locator('[data-test="output"] textarea');
  const previousOutput = await output.count() ? await output.inputValue() : null;
  const containsExpected = typeof expected === 'object' && expected !== null && typeof expected.includes === 'string';
  const wanted = containsExpected ? expected.includes : expected ?? '';
  await page.locator('[data-test="input"] textarea').fill(input);
  const runButton = page.locator('[data-test="run"]');
  if (await runButton.count()) await runButton.click();
  try {
    await output.waitFor({ state: 'visible', timeout });
    await page.waitForFunction(({ hasExpected, containsExpected, wanted, previous }) => {
      const box = document.querySelector('[data-test="output"]');
      const field = box?.querySelector('textarea');
      if (!box || !field || box.classList.contains('vk-text-old')) return false;
      if (hasExpected && containsExpected) return field.value.includes(wanted);
      if (hasExpected) return field.value === wanted;
      return previous === null ? field.value.length > 0 : field.value !== previous;
    }, { hasExpected: expected !== undefined, containsExpected, wanted, previous: previousOutput }, { timeout });
  } catch (error) {
    const state = await page.evaluate(() => ({
      path: location.pathname,
      input: document.querySelector('[data-test="input"] textarea')?.value,
      output: document.querySelector('[data-test="output"] textarea')?.value
        ?? document.querySelector('[data-test="output"]')?.innerText,
      outputClass: document.querySelector('[data-test="output"]')?.className,
      alert: document.querySelector('[data-test="run-alert"]')?.textContent?.trim(),
      buttons: [...document.querySelectorAll('button')]
        .filter((button) => button.getClientRects().length > 0)
        .map((button) => ({ text: button.innerText.trim(), disabled: button.disabled })),
    }));
    throw new Error(`native text output did not match ${JSON.stringify(expected)}; state=${JSON.stringify(state)}; waitError=${error.message}`);
  }
  return await output.inputValue();
}

async function runError(page, input, expectedMessage) {
  await page.locator('[data-test="input"] textarea').fill(input);
  await page.locator('[data-test="run"]').click();
  const alert = page.locator('[data-test="run-alert"]');
  await page.waitForFunction(() => Boolean(document.querySelector('[data-test="run-alert"]')?.textContent?.trim()), undefined, { timeout });
  assert.equal(await page.locator('[data-test="output"]').count(), 0, 'failed input should not produce a successful output');
  assert.match(await alert.innerText(), expectedMessage, 'the UI should explain the rejected input');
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
    await runText(page, 'Ola Virki', 'Byn Ivexv');
    await runText(page, 'Byn Ivexv', 'Ola Virki');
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

test('OmniTools substring alias honors start, length, multiline, reverse, and zero-length input', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/extract-substring', '/extract-substring', async (page) => {
    await setOption(page, 0, '2');
    await setOption(page, 1, '3');
    await runText(page, 'abcdef', 'bcd');

    await toggleOption(page, 3);
    await runText(page, 'abcdef', 'dcb');

    await toggleOption(page, 2);
    await runText(page, 'abcdef\n123456', 'dcb\n432');

    await setOption(page, 1, '0');
    await runText(page, 'abcdef', '');
    await runText(page, '   ', '');
  });
});

test('OmniTools join alias honors its separator, blank-line, and trailing-space choices', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/join', '/join-text', async (page) => {
    await setOption(page, 0, ',');
    await runText(page, 'a  \n\nb', 'a,b');

    await toggleOption(page, 1);
    await runText(page, 'a  \n\nb', 'a,,b');

    await toggleOption(page, 2);
    await runText(page, 'a  \nb  ', 'a  ,b  ');

    await runText(page, '   ', '');
  });
});

test('OmniTools rotate alias honors step, direction, and multiline settings', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/rotate', '/rotate-text', async (page) => {
    await setOption(page, 0, '2');
    await runText(page, 'abcdef', 'efabcd');

    await selectSegment(page, 1, 1);
    await runText(page, 'abcdef', 'cdefab');

    await toggleOption(page, 2);
    await runText(page, 'abcdef\nghijkl', 'cdef\nghijklab');

    await toggleOption(page, 2);
    await runText(page, 'abcdef\nghijkl', 'cdefab\nijklgh');
  });
});

test('OmniTools split alias exercises symbol, regex, fixed-length, and chunk modes in the UI', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/split', '/split-text', async (page) => {
    await setOption(page, 1, ',');
    await setOption(page, 5, '|');
    await runText(page, 'one,two,three', 'one|two|three');

    await selectFieldOption(page, 0, 1);
    await setOption(page, 2, '[,;]');
    await runText(page, 'one,two;three', 'one|two|three');

    await selectFieldOption(page, 0, 2);
    await setOption(page, 3, '2');
    await runText(page, 'abcdef', 'ab|cd|ef');

    await selectFieldOption(page, 0, 3);
    await setOption(page, 4, '3');
    await setOption(page, 6, '[');
    await setOption(page, 7, ']');
    await runText(page, 'abcdefg', '[abc]|[de]|[fg]');

    await setOption(page, 4, '8');
    await runError(page, 'abcdefg', /text|chunks/i);
  });
});

test('OmniTools palindrome checker alias honors symbol and regex separators as a live tool', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/palindrome', '/palindrome-checker', async (page) => {
    await runText(page, 'radar level hello anna', 'true true false true');

    await setOption(page, 1, ',');
    await runText(page, 'mom,dad,wow,test', 'true,true,true,false');

    await selectSegment(page, 0, 1);
    await setOption(page, 2, '\\s+');
    await runText(page, 'level  madam   test', 'true\\s+true\\s+false');

    await runText(page, '   ', '');
  });
});

test('OmniTools table converter alias honors autodetect and both selectable formats', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/table-text-converter', '/table-text-converter', async (page) => {
    const markdown = '| Name | Count |\n| --- | --- |\n| Widget | 7 |';
    await runText(page, markdown, markdown);

    await toggleOption(page, 0);
    await selectFieldOption(page, 'Source format', 1);
    await selectFieldOption(page, 'Output format', 5);
    const output = await runText(page, 'Name,Count\nWidget,7', '[\n  {\n    "Name": "Widget",\n    "Count": "7"\n  }\n]');
    assert.deepEqual(JSON.parse(output), [{ Name: 'Widget', Count: '7' }], 'JSON output should preserve exact table cells');

    await selectFieldOption(page, 'Source format', 3);
    await runError(page, '<div>not a table</div>', /table|html/i);
  });
});

test('OmniTools truncate alias honors side, length, line, indicator, and indicator validation', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/truncate', '/truncate-text', async (page) => {
    await setOption(page, 1, '5');
    await setOption(page, 4, '...');
    await toggleOption(page, 3);
    await runText(page, 'abcdef', 'ab...');

    await selectSegment(page, 0, 1);
    await runText(page, 'abcdef', '...ef');

    await toggleOption(page, 2);
    await runText(page, 'abcdef\n123456', '...ef\n...56');

    await toggleOption(page, 3);
    await runText(page, 'abcdef\n123456', 'bcdef\n23456');

    await setOption(page, 1, '2');
    await toggleOption(page, 3);
    await runError(page, 'abcdef', /cut mark|cut text/i);
  });
});

test('OmniTools hidden-character alias reports exact code points while options filter the result', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/hidden-character-detector', '/hidden-character-detector', async (page) => {
    const input = 'A\u200B\u202E';
    let output = await runTextRead(page, input, { includes: 'Found 2 hidden character(s):' });
    assert.match(output, /Found 2 hidden character\(s\)/);
    assert.match(output, /Position 1: Zero Width Space \(U\+200B\)/);
    assert.match(output, /Position 2: Right-to-Left Override \(U\+202E\)/);
    assert.match(output, /  Unicode: U\+200B/);

    await toggleOption(page, 0);
    output = await runTextRead(page, input, { includes: 'Found 2 hidden character(s):' });
    assert.doesNotMatch(output, /  Unicode: U\+200B/);

    await toggleOption(page, 2);
    output = await runTextRead(page, input, { includes: 'Zero Width Space (U+200B)' });
    assert.match(output, /Zero Width Space/);

    await toggleOption(page, 1);
    output = await runTextRead(page, input, { includes: 'Found 1 hidden character(s):' });
    assert.match(output, /Found 1 hidden character\(s\)/);
    assert.match(output, /Zero Width Space/);

    await toggleOption(page, 3);
    await runText(page, input, 'No hidden characters detected in the text.');
  });
});

test('OmniTools randomize-case alias returns a deterministic exact output from a seeded browser', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/randomize-case', '/randomize-case', async (page) => {
    await runText(page, 'Ola Virki!', 'ola virki!');
  }, () => {
    Math.random = () => 0.1;
  });
});

test('OmniTools duplicate alias honors splitting, joining, copies, interweaving, and reverse order', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/duplicate', '/list-duplicates', async (page) => {
    await runText(page, 'Hello World', 'Hello World Hello World');

    await setOption(page, 1, ' ');
    await setOption(page, 2, '|');
    await setOption(page, 3, '3');
    await runText(page, 'a b', 'a|b|a|b|a|b');

    await toggleOption(page, 4);
    await runText(page, 'a b', 'a|a|b|b|a|b');

    await toggleOption(page, 5);
    await runText(page, 'a b', 'a|b|b|a|b|a');

    await selectSegment(page, 0, 1);
    await setOption(page, 1, '(');
    await runError(page, 'a b', /regular expression|regex/i);
  });
});

test('OmniTools most-popular alias honors filtering, case, formatting, sorting, and regex options', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/find-most-popular', '/list-most-popular', async (page) => {
    await runText(page, 'b,a,b', 'a: 1\nb: 2');

    await toggleOption(page, 2);
    await toggleOption(page, 3);
    await toggleOption(page, 4);
    await runText(page, ' apple,,Apple,banana', 'apple: 2\nbanana: 1');

    await selectSegment(page, 5, 0);
    await selectSegment(page, 6, 1);
    await runText(page, 'apple,banana,apple,orange,banana,apple', 'apple: 3 (50.00%)\nbanana: 2 (33.33%)\norange: 1 (16.67%)');

    await selectSegment(page, 5, 2);
    await selectSegment(page, 0, 1);
    await setOption(page, 1, '\\d+');
    await runText(page, 'apple1banana2apple3orange4banana5apple6', 'apple: 3 (3 / 6)\nbanana: 2 (2 / 6)\norange: 1 (1 / 6)');

    await setOption(page, 1, '[');
    await runError(page, 'apple1banana2', /regular expression|regex/i);
  });
});

test('OmniTools chunk alias honors grouping, separators, wrappers, empty items, and padding', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/chunk', '/list-chunk', async (page) => {
    await setOption(page, 2, '3');
    await setOption(page, 3, '-');
    await setOption(page, 4, ' | ');
    await setOption(page, 5, '[');
    await setOption(page, 6, ']');
    await toggleOption(page, 8);
    await setOption(page, 9, 'x');
    await runText(page, 'a,b,c,d,e', '[a-b-c] | [d-e-x]');

    await toggleOption(page, 7);
    await runText(page, 'a,,b,c,d', '[a--b] | [c-d-x]');

    await selectSegment(page, 0, 1);
    await setOption(page, 1, '\\d');
    await runText(page, 'a1b2c3d', '[a-b-c] | [d-x-x]');

    await setOption(page, 1, '(');
    await runError(page, 'a1b2c3d', /regular expression|regex/i);
  });
});

test('OmniTools list-rotate alias honors direction, step, separators, and regex input', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/rotate', '/list-rotate', async (page) => {
    await setOption(page, 4, '|');
    await runText(page, 'a,b,c,d', 'd|a|b|c');

    await toggleOption(page, 2);
    await setOption(page, 3, '2');
    await runText(page, 'a,b,c,d', 'c|d|a|b');

    await selectSegment(page, 0, 1);
    await setOption(page, 1, '\\s+');
    await runText(page, 'a b c d', 'c|d|a|b');

    await setOption(page, 1, '+');
    await runError(page, 'a b', /regular expression|regex/i);
  });
});

test('OmniTools list-shuffle alias preserves exact seeded order, length, separator, and validation', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/shuffle', '/list-shuffle', async (page) => {
    await setOption(page, 2, '2');
    await setOption(page, 3, '|');
    await runText(page, 'a,b,c', 'b|c');

    await selectSegment(page, 0, 1);
    await setOption(page, 1, '\\s+');
    await setOption(page, 2, '');
    await setOption(page, 3, ',');
    await runText(page, 'a b c', 'b,c,a');

    await setOption(page, 2, '0');
    await runError(page, 'a b', /number|zero|positive/i);
  }, () => {
    Math.random = () => 0.1;
  });
});

test('OmniTools list-truncate alias honors start/end, length, separators, and invalid length', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/truncate', '/list-truncate', async (page) => {
    await runText(page, 'a,b,c,d,e', 'a,b,c');

    await setOption(page, 2, '|');
    await setOption(page, 3, '2');
    await toggleOption(page, 4);
    await runText(page, 'a,b,c,d,e', 'd|e');

    await selectSegment(page, 0, 1);
    await setOption(page, 1, '\\s+');
    await runText(page, 'a b c d e', 'd|e');

    await setOption(page, 3, '');
    await runError(page, 'a b', /length|number/i);
  });
});

test('OmniTools list-unwrap alias honors wrappers, nesting, trimming, and empty items', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/unwrap', '/list-unwrap', async (page) => {
    await setOption(page, 2, '|');
    await setOption(page, 3, '#');
    await setOption(page, 4, '#');
    await runText(page, '###Hello###\n#World###', 'Hello|World');

    await toggleOption(page, 5);
    await runText(page, '###Hello###\n#World###', '##Hello##|World##');

    await toggleOption(page, 6);
    await toggleOption(page, 7);
    await runText(page, '#A#\n\n#B#', 'A||B');

    await selectSegment(page, 0, 1);
    await setOption(page, 1, '[,;]');
    await runText(page, '#A#,#B#;#C#', 'A|B|C');

    await setOption(page, 1, '(');
    await runError(page, 'a b', /regular expression|regex/i);
  });
});

test('OmniTools list-wrap alias honors separator, empty items, and both wrapper fields', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/wrap', '/list-wrap', async (page) => {
    await runText(page, 'apple,banana,,orange', '"apple","banana","orange"');
    const removeEmptyItems = page.locator('.vk-form .vk-field').nth(3).getByRole('switch');
    assert.equal(await removeEmptyItems.isChecked(), true, 'empty list items should be removed by default');

    await setOption(page, 2, '|');
    await setOption(page, 4, '[');
    await setOption(page, 5, ']');
    assert.equal(await removeEmptyItems.isChecked(), true, 'changing separators and wrappers should preserve the empty-item choice');
    await runText(page, 'a,,b', '[a]|[b]');

    await toggleOption(page, 3);
    await runText(page, 'a,,b', '[a]|[]|[b]');
    await toggleOption(page, 3);
    await runText(page, 'a,,b', '[a]|[b]');

    await selectSegment(page, 0, 1);
    await setOption(page, 1, '\\s+');
    await runText(page, 'a b', '[a]|[b]');

    await setOption(page, 1, '(');
    await runError(page, 'a b', /regular expression|regex/i);
  });
});

// Typed input that must end in an explanation, for live tools too (they have no run button).
async function expectAlert(page, input, expectedMessage) {
  await page.locator('[data-test="input"] textarea').fill(input);
  const runButton = page.locator('[data-test="run"]');
  if (await runButton.count()) await runButton.click();
  await page.waitForFunction(
    (source) => new RegExp(source, 'i').test(document.querySelector('[data-test="run-alert"]')?.textContent ?? ''),
    expectedMessage.source,
    { timeout },
  );
}

test('OmniTools censor alias censors every listed word', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/censor', '/censor-words', async (page) => {
    await setOption(page, 0, 'secret\nkey', 'textarea');
    await setOption(page, 2, '#');
    await runText(page, 'secret key, keys', '###### ###, keys');
  });
});

test('OmniTools repeat alias reads an escaped line break and refuses a result too big to build', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/repeat', '/repeat-text', async (page) => {
    await setOption(page, 0, '2');
    await setOption(page, 1, '\\n');
    await runText(page, 'xy', 'xy\nxy');

    await setOption(page, 0, '10000000000');
    await expectAlert(page, 'xyz', /too large/);
  });
});

test('OmniTools palindrome checker alias explains a broken regular expression', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/palindrome', '/palindrome-checker', async (page) => {
    await selectSegment(page, 0, 1);
    await setOption(page, 2, '(');
    await expectAlert(page, 'level madam', /regular expression/);
  });
});

test('OmniTools split alias splits by the default regular expression and explains a broken one or a short text', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/split', '/split-text', async (page) => {
    await selectFieldOption(page, 0, 1);
    await runText(page, 'a b   c', 'a\nb\nc');

    await setOption(page, 2, '(');
    await expectAlert(page, 'a b', /regular expression/);

    await selectFieldOption(page, 0, 3);
    await expectAlert(page, 'ab', /shorter than the number of parts/);
  });
});

test('OmniTools unwrap alias honors a typed symbol separator and the trim switch', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/unwrap', '/list-unwrap', async (page) => {
    await setOption(page, 1, ';');
    await setOption(page, 2, '|');
    await setOption(page, 3, '#');
    await setOption(page, 4, '#');
    await runText(page, '# A #;# B #', 'A|B');

    await toggleOption(page, 6);
    await runText(page, '# A #;# B #', ' A | B ');
  });
});

test('OmniTools wrap alias honors a typed symbol separator', { timeout: 120_000 }, async () => {
  await withTool('/omni/list/wrap', '/list-wrap', async (page) => {
    await setOption(page, 1, ';');
    await runText(page, 'a,b;c', '"a,b","c"');
  });
});

const tableText = (name) => ({
  markdown: `| Name | Count |\n| --- | --- |\n| ${name} | 7 |`,
  csv: `Name,Count\n${name},7`,
  tsv: `Name\tCount\n${name}\t7`,
  html: `<table>\n  <thead>\n    <tr>\n      <th>Name</th>\n      <th>Count</th>\n    </tr>\n  </thead>\n  <tbody>\n    <tr>\n      <td>${name}</td>\n      <td>7</td>\n    </tr>\n  </tbody>\n</table>`,
  mysql: `+--------+-------+\n| Name   | Count |\n+--------+-------+\n| ${name} | 7     |\n+--------+-------+`,
  json: `[\n  {\n    "Name": "${name}",\n    "Count": "7"\n  }\n]`,
});
const tableFormats = ['markdown', 'csv', 'tsv', 'html', 'mysql', 'json'];

test('OmniTools table converter alias reads and writes all six formats and explains unreadable tables', { timeout: 300_000 }, async () => {
  await withTool('/omni/string/table-text-converter', '/table-text-converter', async (page) => {
    for (const [index, format] of tableFormats.entries()) {
      await selectFieldOption(page, 'Output format', index);
      await runText(page, tableText('Widget').csv, tableText('Widget')[format]);
    }

    // Autodetection reads each format. Every one carries its own name, so an earlier result cannot pass.
    await selectFieldOption(page, 'Output format', 0);
    for (const [index, format] of tableFormats.entries()) {
      const name = `Auto0${index}`;
      await runText(page, tableText(name)[format], tableText(name).markdown);
    }

    await toggleOption(page, 0);
    for (const [index, format] of tableFormats.entries()) {
      const name = `Pick0${index}`;
      await selectFieldOption(page, 'Source format', index);
      await runText(page, tableText(name)[format], tableText(name).markdown);
    }

    await expectAlert(page, '{broken', /JSON has a mistake/);
    await selectFieldOption(page, 'Source format', 0);
    await expectAlert(page, '+---+', /no table data/);
  });
});

test('OmniTools clock-truncation alias honors both precisions, zero printing and padding, and explains a bad time', { timeout: 120_000 }, async () => {
  await withTool('/omni/time/truncate-clock-time', '/truncate-clock-time', async (page) => {
    await runText(page, '1:2:3', '01:02');
    await toggleOption(page, 1);
    await runText(page, '1:2:3', '01:02:00');
    await toggleOption(page, 2);
    await runText(page, '1:2:3', '1:2:0');
    await selectSegment(page, 0, 1);
    await runText(page, '1:2:3', '1:0:0');
    await toggleOption(page, 1);
    await runText(page, '1:2:3', '1');
    await toggleOption(page, 2);
    await runText(page, '1:2:3\n14:30:05', '01\n14');
    await expectAlert(page, 'ab:cd', /not a valid time/);
  });
});

test('OmniTools leap-year alias applies the century rules and names an invalid year', { timeout: 120_000 }, async () => {
  await withTool('/omni/time/check-leap-years', '/check-leap-years', async (page) => {
    await runText(page, '2024\n1900\n2000\n2023\nabc', '2024 is a leap year.\n1900 is not a leap year.\n2000 is a leap year.\n2023 is not a leap year.\nabc: Invalid year');
  });
});

test('OmniTools Discord timestamp alias writes every format, in UTC or local time, and marks a bad date', { timeout: 180_000 }, async () => {
  await withTool('/omni/time/discord-timestamp', '/discord-timestamp', async (page) => {
    for (const [index, format] of ['t', 'T', 'd', 'D', 'f', 'F', 'R'].entries()) {
      await selectFieldOption(page, 1, index);
      await runText(page, '2024-01-02T03:04:05', `<t:1704164645:${format}>`);
    }
    await toggleOption(page, 0);
    await runText(page, '2024-01-02T03:04:05', '<t:1704175445:R>');
    await runText(page, 'not a date', '\u274C  not a date');
  }, undefined, { timezoneId: 'America/Sao_Paulo' });
});

test('OmniTools insert-columns alias honors every position, fill, comment and quote option, and explains bad input', { timeout: 180_000 }, async () => {
  await withTool('/omni/csv/insert-csv-columns', '/insert-csv-columns', async (page) => {
    await setOption(page, 0, 'c\n3', 'textarea');
    await runText(page, 'a,b\n#note\n1,2', 'a,b,c\n1,2,3');

    await selectSegment(page, 6, 0);
    await runText(page, 'a,b\n1,2', 'c,a,b\n3,1,2');

    await selectSegment(page, 6, 2);
    await setOption(page, 8, 'a');
    await runText(page, 'a,b\n1,2', 'a,c,b\n1,3,2');

    await selectSegment(page, 7, 1);
    await setOption(page, 9, '2');
    await runText(page, 'a,b\n1,2', 'a,b,c\n1,2,3');

    await selectSegment(page, 6, 1);
    await runText(page, 'a,b\n1', 'a,b,c\n1,,3');
    await toggleOption(page, 4);
    await setOption(page, 5, '0');
    await runText(page, 'a,b\n1', 'a,b,c\n1,0,3');

    await setOption(page, 3, '//');
    await runText(page, '//note\na,b\n4,5', 'a,b,c\n4,5,3');

    await setOption(page, 1, ';');
    await setOption(page, 2, "'");
    await runText(page, "'x';b\n4;5", 'x;b;c\n4;5;3');
    // A quoted cell that holds the separator must stay one cell.
    await runText(page, "'x;y';b\n4;5", "'x;y';b;c\n4;5;3");

    await selectSegment(page, 6, 2);
    await selectSegment(page, 7, 0);
    await setOption(page, 8, 'zzz');
    await expectAlert(page, 'a;b\n1;2', /no column with that name/);
    await setOption(page, 0, '', 'textarea');
    await expectAlert(page, 'a;b\n6;7', /no columns to insert/);
  });
});

test('OmniTools swap-columns alias honors positions, names, filling, comments and empty lines, and explains bad columns', { timeout: 180_000 }, async () => {
  await withTool('/omni/csv/swap-csv-columns', '/swap-csv-columns', async (page) => {
    await runText(page, 'a,b,c\n1,2,3', 'b,a,c\n2,1,3');
    await setOption(page, 4, '3');
    await runText(page, 'a,b,c\n1,2,3', 'c,b,a\n3,2,1');

    await toggleOption(page, 0);
    await toggleOption(page, 3);
    await setOption(page, 2, 'b');
    await setOption(page, 5, 'c');
    await runText(page, 'a,b,c\n1,2,3', 'a,c,b\n1,3,2');

    await setOption(page, 2, 'a');
    await setOption(page, 5, 'b');
    await runText(page, 'a,b,c\n1', 'b,a,c\n,1,');
    await toggleOption(page, 6);
    await setOption(page, 7, 'z');
    await runText(page, 'a,b,c\n1', 'b,a,c\nz,1,z');

    await runText(page, 'a,b\n#x,y\n1,2', 'b,a\n2,1');
    await toggleOption(page, 8);
    await runText(page, 'a,b\n#x,y\n1,2', 'b,a\ny,#x\n2,1');
    await toggleOption(page, 8);
    await setOption(page, 9, '//');
    await runText(page, 'a,b\n//x,y\n3,4', 'b,a\n4,3');

    await runText(page, 'a,b\n\n5,6', 'b,a\n6,5');
    await toggleOption(page, 10);
    await runText(page, 'a,b\n\n5,6', 'b,a\nz,z\n6,5');

    // A quoted cell that holds a comma must stay one cell.
    await runText(page, 'a,b\n"x,y",2', 'b,a\n2,"x,y"');

    await setOption(page, 5, 'zzz');
    await expectAlert(page, 'a,b\n1,2', /was not found/);
    await toggleOption(page, 3);
    await setOption(page, 4, '9');
    await expectAlert(page, 'a,b\n8,9', /past the number of columns/);
  });
});

test('OmniTools rotate alias leaves the text as it is for a step of zero', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/rotate', '/rotate-text', async (page) => {
    await setOption(page, 0, '0');
    await runText(page, 'abcdef', 'abcdef');
    await setOption(page, 0, '-1');
    await runText(page, 'abcdef', 'bcdefa');
  });
});

test('OmniTools substring alias keeps the start position at 1 or more', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/extract-substring', '/extract-substring', async (page) => {
    await setOption(page, 0, '0');
    await runText(page, 'abcdefg', 'abcde');
    assert.equal(await page.locator('.vk-form .vk-field').nth(0).locator('input').first().inputValue(), '1');
  });
});

test('OmniTools ROT13 alias leaves digits, punctuation and accented letters alone', { timeout: 120_000 }, async () => {
  await withTool('/omni/string/rot13', '/rot13', async (page) => {
    await runText(page, 'AbZ, 123! é\nnm', 'NoM, 123! é\naz');
  });
});

test('OmniTools CSV-separator alias honors both separators, both quote characters, comments, empty lines and quoting', { timeout: 180_000 }, async () => {
  await withTool('/omni/csv/change-csv-separator', '/change-csv-separator', async (page) => {
    const input = 'name,note\n"a;b",2\n#c\n\n3,4';
    await runText(page, input, 'name;note\n"a;b";2\n\n3;4');
    await toggleOption(page, 3);
    await runText(page, input, 'name;note\n"a;b";2\n3;4');
    await toggleOption(page, 5);
    await setOption(page, 6, "'");
    await runText(page, input, "'name';'note'\n'a;b';'2'\n'3';'4'");
    await toggleOption(page, 5);
    await setOption(page, 0, ';');
    await setOption(page, 4, ',');
    await runText(page, 'a;b', 'a,b');
    await setOption(page, 1, "'");
    await setOption(page, 2, '//');
    await runText(page, "//n\n'a;b';c", 'a;b,c');
  });
});

test('OmniTools CSV-to-TSV alias honors separator, quote, comment, header and empty-line options', { timeout: 180_000 }, async () => {
  await withTool('/omni/csv/csv-to-tsv', '/csv-to-tsv', async (page) => {
    const input = 'name,note\n"x,y",2\n#c\n\n3,4';
    await runText(page, input, 'name\tnote\nx,y\t2\n3\t4');
    await toggleOption(page, 3);
    await runText(page, input, 'x,y\t2\n3\t4');
    await toggleOption(page, 3);
    await toggleOption(page, 4);
    await runText(page, input, 'name\tnote\nx,y\t2\n\n3\t4');
    await setOption(page, 0, ';');
    await setOption(page, 1, "'");
    await setOption(page, 2, '//');
    await runText(page, "//n\n'a;b';c", 'a;b\tc');
  });
});

test('OmniTools CSV rows-to-columns alias fills, removes comments and keeps quoted commas', { timeout: 180_000 }, async () => {
  await withTool('/omni/csv/csv-rows-to-columns', '/csv-rows-to-columns', async (page) => {
    const input = 'a,b,c\n1,2\n//x';
    await runText(page, input, 'a,1\nb,2\nc,x');
    await setOption(page, 1, '?');
    await runText(page, input, 'a,1\nb,2\nc,?');
    await toggleOption(page, 0);
    await runText(page, input, 'a,1\nb,2\nc,');
    await setOption(page, 2, '#');
    await runText(page, '#n\na,b', 'a\nb');
    await setOption(page, 2, '');
    await runText(page, 'a,b\n1,2', 'a,1\nb,2');
    await runText(page, '"x,y",b', '"x,y"\nb');
  });
});

test('OmniTools transpose alias honors separator, quote, comment and fill options', { timeout: 180_000 }, async () => {
  await withTool('/omni/csv/transpose-csv', '/transpose-csv', async (page) => {
    await runText(page, '1,2\n#c\n\n3', '1,3\n2,');
    await toggleOption(page, 3);
    await runText(page, '1,2\n3', '1,3\n2,x');
    await setOption(page, 4, '?');
    await runText(page, '1,2\n3', '1,3\n2,?');
    await setOption(page, 2, '//');
    await runText(page, '//c\n1,2', '1\n2');
    await setOption(page, 0, ';');
    await runText(page, 'a;b\nc;d', 'a;c\nb;d');
    await setOption(page, 1, "'");
    await runText(page, "'x;y';b", "'x;y'\nb");
  });
});

test('OmniTools incomplete-CSV alias reports missing columns, values and lines with their real line numbers', { timeout: 180_000 }, async () => {
  const columns = (line) => `Title: Found missing column(s) on line ${line}\nMessage: Line ${line} has 1 missing column(s).`;
  const values = (line) => `Title: Found missing values on line ${line}\nMessage: Empty values on line ${line}: column 2.`;
  await withTool('/omni/csv/find-incomplete-csv-records', '/find-incomplete-csv-records', async (page) => {
    const input = 'a,b,c\n1,2\n1,,3';
    await runText(page, input, `${columns(2)}\n\n${values(3)}`);
    await runText(page, 'a,b\n1,2', 'The Csv input is complete.');
    await toggleOption(page, 4);
    await runText(page, input, columns(2));
    await toggleOption(page, 4);
    await toggleOption(page, 5);
    await setOption(page, 6, '1');
    await runText(page, input, columns(2));
    await toggleOption(page, 5);
    await toggleOption(page, 3);
    await runText(page, 'a,b\n\n1,2', 'Title: Missing Line\nMessage: Line 2 is empty.');
    await toggleOption(page, 3);
    await setOption(page, 0, ';');
    await setOption(page, 1, "'");
    await setOption(page, 2, '//');
    await runText(page, "//c\n'a;a';b\n1", columns(3));
  });
});

test('OmniTools TSV-to-JSON alias honors delimiter, quote, comment, headers, types, empty lines and indentation', { timeout: 180_000 }, async () => {
  const json = (value, space) => JSON.stringify(value, null, space);
  await withTool('/omni/csv/tsv-to-json', '/tsv-to-json', async (page) => {
    const input = 'name\tqty\tok\n#c\nbolt\t4\ttrue';
    await runText(page, input, json([{ name: 'bolt', qty: 4, ok: true }], 2));
    await runText(page, 'a\tb\tc\n1\t\t3', json([{ a: 1, b: '', c: 3 }], 2));
    await toggleOption(page, 5);
    await runText(page, input, json([{ name: 'bolt', qty: '4', ok: 'true' }], 2));
    await toggleOption(page, 3);
    await runText(page, input, json([['name', 'qty', 'ok'], ['bolt', '4', 'true']], 2));
    await setOption(page, 7, '4');
    await runText(page, 'a', json([['a']], 4));
    await selectSegment(page, 6, 1);
    await runText(page, 'a', json([['a']], '\t'));
    await selectSegment(page, 6, 2);
    await setOption(page, 0, ',');
    await setOption(page, 1, "'");
    await setOption(page, 2, '//');
    await runText(page, "//c\n'a,b',c", '[["a,b","c"]]');
    await runText(page, ',,\nx', '[["x"]]');
    await toggleOption(page, 4);
    await runText(page, ',,\nx', '[["","",""],["x"]]');
  });
});

// A generator has no input box: it computes from its options when the button is clicked.
async function generate(page, expected) {
  await page.locator('[data-test="run"]').click();
  await page.waitForFunction((wanted) => {
    const box = document.querySelector('[data-test="output"]');
    return box && !box.classList.contains('vk-text-old') && box.querySelector('textarea')?.value === wanted;
  }, expected, { timeout });
}

test('OmniTools arithmetic-sequence alias honors first term, difference, count and separator', { timeout: 120_000 }, async () => {
  await withTool('/omni/number/arithmetic-sequence', '/arithmetic-sequence', async (page) => {
    await generate(page, '1, 3, 5, 7, 9, 11, 13, 15, 17, 19');
    await setOption(page, 0, '5');
    await setOption(page, 1, '-2');
    await setOption(page, 2, '3');
    await setOption(page, 3, ' | ');
    await generate(page, '5 | 3 | 1');
    await setOption(page, 3, '\\n');
    await generate(page, '5\n3\n1');
    await setOption(page, 2, '0');
    await generate(page, '5');
  });
});

test('OmniTools number-generator alias honors start, step, count and separator', { timeout: 120_000 }, async () => {
  await withTool('/omni/number/generate', '/number-generator', async (page) => {
    await generate(page, '1\n2\n3\n4\n5\n6\n7\n8\n9\n10');
    await setOption(page, 0, '10');
    await setOption(page, 1, '-3');
    await setOption(page, 2, '4');
    await setOption(page, 3, ',');
    await generate(page, '10,7,4,1');
    await setOption(page, 2, '0');
    await generate(page, '');
  });
});

test('OmniTools sum alias honors both ways of finding numbers, the separator and the running sum', { timeout: 120_000 }, async () => {
  await withTool('/omni/number/sum', '/sum-numbers', async (page) => {
    await runText(page, 'a 10.5, b -2 and 3', '11.5');
    await toggleOption(page, 2);
    await runText(page, '10.5\n-2\n3', '10.5\n8.5\n11.5\n');
    await toggleOption(page, 2);
    await selectSegment(page, 0, 1);
    await runText(page, '1\nx\n2,5\n3', '4');
    await setOption(page, 1, ';');
    await runText(page, '1; 2;abc;4', '7');
  });
});

test('OmniTools number-to-words alias honors both switches and explains a line that is not a number', { timeout: 120_000 }, async () => {
  await withTool('/omni/number/number-to-words', '/number-to-words', async (page) => {
    await runText(page, '105\n\n2.50', 'One Hundred And Five\n\nTwo Point Five');
    await toggleOption(page, 1);
    await runText(page, '105', 'One Hundred Five');
    await toggleOption(page, 0);
    await runText(page, '105', 'ONE HUNDRED FIVE');
    await runError(page, '12\nabc', /not a number/i);
  });
});

async function withCsvConverter(alias, action) {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript(() => localStorage.setItem('locale', 'en'));
    const page = await context.newPage();
    await page.goto(`${baseUrl}${alias}`, { waitUntil: 'domcontentloaded', timeout });
    await page.waitForFunction(() => location.pathname === '/csv-to-data', undefined, { timeout });
    await page.locator('input[type="file"]').first().waitFor({ state: 'attached', timeout });
    await action(page);
  } finally {
    await browser.close();
  }
}

const convertButton = (page) => page.getByRole('button', { name: 'Convert', exact: true });

async function chooseFormat(page, label) {
  await page.locator('.n-base-selection').click();
  await page.locator('.n-base-select-option').filter({ hasText: new RegExp(`^${label.replace(/[()]/g, '\\$&')}$`) }).click();
}

async function convertCsv(page, csv, expected) {
  if (csv !== null) await page.locator('textarea').first().fill(csv);
  await convertButton(page).click();
  const output = page.locator('[data-test-id="area-content"]');
  try {
    await page.waitForFunction((wanted) => document.querySelector('[data-test-id="area-content"]')?.textContent === wanted, expected, { timeout: 15_000 });
  } catch {
    assert.equal(await output.count() ? await output.textContent() : '(no output)', expected);
  }
}

const people = 'name,age\nAna,31\n"Bo, Jr",7';
const json = (value) => JSON.stringify(value, null, 2);

test('OmniTools CSV-to-XML and CSV-to-YAML addresses convert pasted CSV to every format', { timeout: 300_000 }, async () => {
  await withCsvConverter('/omni/csv/csv-to-yaml', async (page) => {
    await page.getByText('Content', { exact: true }).click();
    await convertCsv(page, people, json([{ name: 'Ana', age: '31' }, { name: 'Bo, Jr', age: '7' }]));
    await chooseFormat(page, 'YAML');
    await convertCsv(page, null, '- name: Ana\n  age: "31"\n- name: Bo, Jr\n  age: "7"\n');
    await page.getByRole('checkbox').nth(0).click();
    await convertCsv(page, null, '- name: Ana\n  age: 31\n- name: Bo, Jr\n  age: 7\n');
    await chooseFormat(page, 'SQL INSERT');
    await convertCsv(page, null, "INSERT INTO TableName (name, age) VALUES ('Ana', 31);\nINSERT INTO TableName (name, age) VALUES ('Bo, Jr', 7);");
    await page.getByRole('checkbox').nth(0).click();
    await page.locator('input[type="text"]').last().fill('people');
    await convertCsv(page, "who\nO'Hara", "INSERT INTO people (who) VALUES ('O''Hara');");
    await chooseFormat(page, 'CSV (comma)');
    await convertCsv(page, people, '"name","age"\n"Ana","31"\n"Bo, Jr","7"');
    await chooseFormat(page, 'CSV (semicolon)');
    await convertCsv(page, null, '"name";"age"\n"Ana";"31"\n"Bo, Jr";"7"');
    await chooseFormat(page, 'CSV (tab)');
    await convertCsv(page, null, '"name"\t"age"\n"Ana"\t"31"\n"Bo, Jr"\t"7"');
    await chooseFormat(page, 'Markdown');
    await convertCsv(page, null, '| name | age |\n| --- | --- |\n| Ana | 31 |\n| Bo, Jr | 7 |');

    await chooseFormat(page, 'XLSX');
    const downloaded = page.waitForEvent('download', { timeout });
    await convertButton(page).click();
    const download = await downloaded;
    assert.equal(download.suggestedFilename(), 'people.xlsx');
    const { readFile } = await import('node:fs/promises');
    const module = await import('xlsx');
    const XLSX = module.default ?? module;
    const book = XLSX.read(await readFile(await download.path()));
    assert.deepEqual(book.SheetNames, ['people']);
    assert.deepEqual(XLSX.utils.sheet_to_json(book.Sheets.people), [{ name: 'Ana', age: '31' }, { name: 'Bo, Jr', age: '7' }]);
  });
});

test('OmniTools CSV converter address writes well-formed XML with one root', { timeout: 120_000 }, async () => {
  await withCsvConverter('/omni/csv/csv-to-xml', async (page) => {
    await page.getByText('Content', { exact: true }).click();
    await chooseFormat(page, 'XML');
    await convertCsv(page, people, '<root><row><name>Ana</name><age>31</age></row><row><name>Bo, Jr</name><age>7</age></row></root>');
    await convertCsv(page, 'first name,2nd\n<a>,&', '<root><row><first_name>&lt;a&gt;</first_name><_2nd>&amp;</_2nd></row></root>');
  });
});

test('OmniTools CSV converter address reads a file, nests keys and copes with common CSV shapes', { timeout: 180_000 }, async () => {
  await withCsvConverter('/omni/csv/csv-to-xml', async (page) => {
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'in.csv', mimeType: 'text/csv', buffer: Buffer.from('a.b,c\r\n1,2') });
    await convertCsv(page, null, json([{ 'a.b': '1', c: '2' }]));
    await page.getByRole('checkbox').nth(1).click();
    await convertCsv(page, null, json([{ a: { b: '1' }, c: '2' }]));
    await page.getByText('Content', { exact: true }).click();
    await convertCsv(page, 'a,b\n1,2\n', json([{ a: '1', b: '2' }]));
    await convertCsv(page, '"a","b"\n"say ""hi""","2"', json([{ a: 'say "hi"', b: '2' }]));
    await chooseFormat(page, 'Markdown');
    await page.locator('textarea').first().fill('a,b');
    await convertButton(page).click();
    await page.getByText(/no data rows/i).waitFor({ timeout: 15_000 });
  });
});
