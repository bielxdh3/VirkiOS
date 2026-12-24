import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '@playwright/test';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const timeout = 60_000;

async function withTool(route, nativePath, action, pageInit) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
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
