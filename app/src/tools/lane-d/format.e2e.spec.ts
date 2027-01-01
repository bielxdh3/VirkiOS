import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';
import { format as formatSQL } from 'sql-formatter';

const output = (page: Page) => page.getByTestId('area-content');

async function chooseCSelect(page: Page, label: string, option: string) {
  const select = page.getByText(label, { exact: true }).locator('..');
  const trigger = select.locator('.c-select-input');
  await trigger.click();
  const entry = select.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(trigger).toContainText(option);
}

test.describe('Tool - String escaper', () => {
  const fixture = "Hello \"d\" 's' \\\n\tZ";
  const cases: Record<string, { name: string; normal: string; single: string }> = {
  "raw": {
    "name": "Raw Text",
    "normal": "Hello \"d\" 's' \\\n\tZ",
    "single": "Hello \"d\" 's' \\\\n\tZ"
  },
  "bash": {
    "name": "Bash",
    "normal": "\"Hello \\\"d\\\" 's' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" 's' \\\\\\n\tZ\""
  },
  "pwsh": {
    "name": "PowerShell",
    "normal": "\"Hello \"d\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \"d\" \\'s\\' \\\\\\n\tZ\""
  },
  "c": {
    "name": "C",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "cpp": {
    "name": "C++",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "csharp": {
    "name": "C#",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\\tZ\""
  },
  "csharp_verb": {
    "name": "C# (Verbatim)",
    "normal": "@\"Hello \"\"d\"\" 's' \\\"\n@\"\\tZ\"",
    "single": "@\"Hello \"\"d\"\" 's' \\\" + \"\\n\" + @\"\\tZ\""
  },
  "csharp_interf": {
    "name": "C# (Interpolated)",
    "normal": "$\"Hello \"\"d\"\" 's' \\\"\n$\"\\tZ\"",
    "single": "$\"Hello \"\"d\"\" 's' \\\\n\\tZ\""
  },
  "csharp_raw": {
    "name": "C# (Raw)",
    "normal": "\"\"\"Hello \"d\" 's' \\\"\"\"\n\"\"\"\tZ\"\"\"",
    "single": "\"\"\"Hello \"d\" 's' \\\n\tZ\"\"\""
  },
  "vbnet": {
    "name": "VB.Net",
    "normal": "\"Hello \"\"d\"\" 's' \\\"\n\"\tZ\"",
    "single": "\"Hello \"\"d\"\" 's' \\\" & vbCrLf & \"\tZ\""
  },
  "node": {
    "name": "Node.js",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "python": {
    "name": "Python",
    "normal": "\"Hello \\\"d\\\" 's' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" 's' \\\\\\n\tZ\""
  },
  "html": {
    "name": "HTML",
    "normal": "Hello &quot;d&quot; &apos;s&apos; \\\n\tZ",
    "single": "Hello &quot;d&quot; &apos;s&apos; \\<br />\tZ"
  },
  "rust": {
    "name": "Rust",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "go": {
    "name": "Go",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "ruby": {
    "name": "Ruby",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "php": {
    "name": "PHP",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "swift": {
    "name": "Swift",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "kotlin": {
    "name": "Kotlin",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  },
  "sql": {
    "name": "SQL",
    "normal": "'Hello \"d\" ''s'' \\'\n'\tZ'",
    "single": "'Hello \"d\" ''s'' \\' + CHAR(10 + '\tZ'"
  },
  "java": {
    "name": "Java",
    "normal": "\"Hello \\\"d\\\" \\'s\\' \\\\\"\n\"\tZ\"",
    "single": "\"Hello \\\"d\\\" \\'s\\' \\\\\\n\tZ\""
  }
};

  test('escapes the exact fixture in every target language, with and without single linize', async ({ page }) => {
    await page.goto('/string-escaper');
    await page.getByRole('textbox', { name: 'Your text:', exact: true }).fill(fixture);
    const checkbox = page.getByRole('checkbox', { name: 'Single linize', exact: true });

    for (const expected of Object.values(cases)) {
      await chooseCSelect(page, 'Target language:', expected.name);
      await expect.poll(async () => (await output(page).textContent()) ?? '').toBe(expected.normal);
    }

    await checkbox.click();
    await expect(checkbox).toBeChecked();
    for (const expected of Object.values(cases)) {
      await chooseCSelect(page, 'Target language:', expected.name);
      await expect.poll(async () => (await output(page).textContent()) ?? '').toBe(expected.single);
    }

    await checkbox.click();
    await expect(checkbox).not.toBeChecked();
    await chooseCSelect(page, 'Target language:', 'Raw Text');
    await expect.poll(async () => (await output(page).textContent()) ?? '').toBe(fixture);
    await page.getByRole('textbox', { name: 'Your text:', exact: true }).fill('');
    await expect.poll(async () => (await output(page).textContent()) ?? '').toBe('');
  });
});

test.describe('Tool - SQL prettify', () => {
  const sqlInput = (page: Page) => page.getByPlaceholder('Put your SQL query here...', { exact: true });
  const defaultQuery = 'select field1,field2,field3 from my_table where my_condition;';
  const defaults = {
    keywordCase: 'upper',
    dataTypeCase: 'upper',
    functionCase: 'upper',
    useTabs: false,
    language: 'sql',
    indentStyle: 'standard',
    expressionWidth: 50,
  } as const;

  function expected(query: string, options: Record<string, unknown> = {}) {
    return formatSQL(query, { ...defaults, ...options } as unknown as Parameters<typeof formatSQL>[1]);
  }

  async function expectOutput(page: Page, text: string) {
    await expect
      .poll(async () => (await output(page).innerText()).replace(/\r/g, '').replace(/\n+$/, ''))
      .toBe(text);
  }

  async function expectDownload(page: Page, text: string) {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('output.sql');
    expect(await readFile((await download.path())!, 'utf8')).toBe(text);
  }

  test('formats the default query precisely and formats every dialect, case, indent and width option', async ({
    page,
  }) => {
    await page.goto('/sql-prettify');
    await expect
      .poll(async () => (await output(page).innerText()).replace(/\r/g, '').replace(/\n+$/, ''))
      .toBe('SELECT\n  field1,\n  field2,\n  field3\nFROM\n  my_table\nWHERE\n  my_condition;');

    await sqlInput(page).fill(defaultQuery);
    await expectOutput(page, expected(defaultQuery));
    await expectDownload(page, expected(defaultQuery));

    for (const [label, value] of [
      ['Standard SQL', 'sql'],
      ['GCP BigQuery', 'bigquery'],
      ['IBM DB2', 'db2'],
      ['IBM DB2i (experimental)', 'db2i'],
      ['Apache Hive', 'hive'],
      ['MariaDB', 'mariadb'],
      ['MySQL', 'mysql'],
      ['TiDB', 'tidb'],
      ['Couchbase N1QL', 'n1ql'],
      ['Oracle PL/SQL', 'plsql'],
      ['PostgreSQL', 'postgresql'],
      ['Amazon Redshift', 'redshift'],
      ['SingleStoreDB', 'singlestoredb'],
      ['Snowflake', 'snowflake'],
      ['Spark', 'spark'],
      ['SQLite', 'sqlite'],
      ['SQL Server Transact-SQL', 'transactsql'],
      ['Trino/Presto', 'trino'],
    ] as const) {
      await chooseCSelect(page, 'Dialect', label);
      await expectOutput(page, expected(defaultQuery, { language: value }));
    }

    await chooseCSelect(page, 'Dialect', 'Standard SQL');
    for (const [label, value] of [
      ['UPPERCASE', 'upper'],
      ['lowercase', 'lower'],
      ['Preserve', 'preserve'],
    ] as const) {
      await chooseCSelect(page, 'Keyword case', label);
      await expectOutput(page, expected(defaultQuery, { keywordCase: value }));
    }
    await chooseCSelect(page, 'Keyword case', 'UPPERCASE');

    const tableQuery = 'create table item (id integer, label varchar(20));';
    await sqlInput(page).fill(tableQuery);
    for (const [label, value] of [
      ['UPPERCASE', 'upper'],
      ['lowercase', 'lower'],
      ['Preserve', 'preserve'],
    ] as const) {
      await chooseCSelect(page, 'Datatype case', label);
      await expectOutput(page, expected(tableQuery, { dataTypeCase: value }));
    }
    await chooseCSelect(page, 'Datatype case', 'UPPERCASE');

    const functionQuery = 'select count(*) from users;';
    await sqlInput(page).fill(functionQuery);
    for (const [label, value] of [
      ['UPPERCASE', 'upper'],
      ['lowercase', 'lower'],
      ['Preserve', 'preserve'],
    ] as const) {
      await chooseCSelect(page, 'Function case', label);
      await expectOutput(page, expected(functionQuery, { functionCase: value }));
    }
    await chooseCSelect(page, 'Function case', 'UPPERCASE');

    const indentQuery = 'select field1, field2 from my_table where field1 = 1;';
    await sqlInput(page).fill(indentQuery);
    for (const [label, value] of [
      ['Standard', 'standard'],
      ['Tabular left', 'tabularLeft'],
      ['Tabular right', 'tabularRight'],
    ] as const) {
      await chooseCSelect(page, 'Indent style', label);
      await expectOutput(page, expected(indentQuery, { indentStyle: value }));
    }
    await chooseCSelect(page, 'Indent style', 'Standard');

    const tabs = page.locator('.n-form-item').filter({ hasText: 'Use tabs' }).locator('.n-checkbox');
    await tabs.click();
    await expectOutput(page, expected(indentQuery, { useTabs: true }));
    await tabs.click();
    await expectOutput(page, expected(indentQuery, { useTabs: false }));

    const width = page
      .locator('.n-form-item')
      .filter({ hasText: 'Expressions width' })
      .locator('.n-input-number input');
    await width.fill('20');
    await width.press('Tab');
    await expectOutput(page, expected(indentQuery, { expressionWidth: 20 }));
  });

  test('shows a parsing error instead of stale or broken SQL output', async ({ page }) => {
    await page.goto('/sql-prettify');
    await sqlInput(page).fill("select 'unterminated");

    await expect(page.getByText('Parsing error', { exact: true })).toBeVisible();
    await expect(page.locator('.c-alert')).toContainText('Parse error');
    await expect(output(page)).toHaveCount(0);
  });
});

test.describe('Tool - Stacktrace prettier', () => {
  const stack = (page: Page) => page.locator('pre.stacktrace');
  const input = (page: Page) => page.getByRole('textbox', { name: 'Stacktrace', exact: true });
  const normalize = (text: string) => text.replace(/\r\n/g, '\n');
  const chooseLanguage = (page: Page, label: string) =>
    page.locator('.n-radio').filter({ has: page.getByText(label, { exact: true }) }).click();
  const expectStack = async (page: Page, expected: string) => {
    await expect.poll(async () => normalize((await stack(page).textContent()) ?? '')).toBe(expected);
  };
  const expectClipboard = async (page: Page, buttonName: string, expected: string) => {
    await expect
      .poll(async () => {
        await page.getByRole('button', { name: buttonName, exact: true }).click();
        return normalize(await page.evaluate(() => navigator.clipboard.readText()));
      })
      .toBe(expected);
  };

  test('formats every language, copies text and markdown, toggles wrap and downloads the PNG', async ({ page }) => {
    test.setTimeout(60_000);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/stacktrace-prettier');
    const textbox = input(page);
    const wrap = page.getByRole('checkbox', { name: 'Wrap lines?', exact: true });

    await expect(stack(page)).toHaveText('');
    await expect(page.getByRole('button', { name: 'Copy Formatted (Text)', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Download as PNG', exact: true })).toHaveCount(0);
    await expect.poll(() => stack(page).evaluate(el => getComputedStyle(el).whiteSpace)).toBe('pre-wrap');

    const netInput = 'System.InvalidOperationException: boom'
      + ' at Demo.Service.Run(String name, Int32 count) in /src/Demo.cs:line 42'
      + ' at Demo.Program.Main(String[] args) in /src/Program.cs:line 12';
    const netExpected = [
      'System.InvalidOperationException: boom',
      '   at Demo.Service.Run(String name, Int32 count) in /src/Demo.cs:line 42',
      '   at Demo.Program.Main(String[] args) in /src/Program.cs:line 12',
    ].join('\n');
    await textbox.fill(netInput);
    await expectStack(page, netExpected);
    await expect(stack(page).locator('.st-frame')).toHaveCount(2);
    await expect(stack(page).locator('.st-type')).toHaveText(['Demo.Service', 'Demo.Program']);
    await expect(stack(page).locator('.st-method')).toHaveText(['Run', 'Main']);
    await expect(stack(page).locator('.st-param-type')).toHaveText(['String', 'Int32', 'String[]']);
    await expect(stack(page).locator('.st-param-name')).toHaveText(['name', 'count', 'args']);
    await expect(stack(page).locator('.st-file')).toHaveText(['/src/Demo.cs', '/src/Program.cs']);
    await expect(stack(page).locator('.st-line')).toHaveText(['line 42', 'line 12']);

    await expectClipboard(page, 'Copy Formatted (Text)', netExpected);
    await expectClipboard(page, 'Copy Formatted (Markdown)', '```csharp\n' + netExpected + '\n```');

    await wrap.click();
    await expect(wrap).not.toBeChecked();
    await expect.poll(() => stack(page).evaluate(el => getComputedStyle(el).whiteSpace)).toBe('pre');
    await wrap.click();
    await expect(wrap).toBeChecked();
    await expect.poll(() => stack(page).evaluate(el => getComputedStyle(el).whiteSpace)).toBe('pre-wrap');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download as PNG', exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('stacktrace.png');
    const png = await readFile((await download.path())!);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.readUInt32BE(16)).toBeGreaterThan(0);
    expect(png.readUInt32BE(20)).toBeGreaterThan(0);

    const jsInput = [
      'TypeError: Cannot read properties of undefined',
      'at Object.run (https://example.test/app.js:42:13)',
      'at https://example.test/index.js:8:3',
    ].join('\n');
    await chooseLanguage(page, 'Javascript');
    await textbox.fill(jsInput);
    await expectStack(page, jsInput);
    await expect(stack(page).locator('.st-methodName')).toHaveText(['Object.run']);
    await expect(stack(page).locator('.st-fileName')).toHaveText([
      'https://example.test/app.js',
      'at https://example.test/index.js',
    ]);
    await expect(stack(page).locator('.st-lineNumber')).toHaveText(['42', '8']);
    await expect(stack(page).locator('.st-column')).toHaveText(['13', '3']);

    const pythonInput = [
      'Traceback (most recent call last):',
      'File "/app/main.py", line 12, in run',
      'ValueError: bad input',
    ].join('\n');
    await chooseLanguage(page, 'Python');
    await textbox.fill(pythonInput);
    await expectStack(page, pythonInput);
    await expect(stack(page).locator('.st-intro')).toHaveText(['Traceback (most recent call last):']);
    await expect(stack(page).locator('.st-fileName')).toHaveText(['/app/main.py']);
    await expect(stack(page).locator('.st-lineNumber')).toHaveText(['12']);
    await expect(stack(page).locator('.st-methodName')).toHaveText(['run']);
    await expect(stack(page).locator('.st-exception')).toHaveText(['ValueError']);

    const javaInput = [
      'java.lang.IllegalStateException: failure',
      'at com.example.Service.run(Service.java:42)',
      'at com.example.Main.main(Main.java:12)',
    ].join('\n');
    await chooseLanguage(page, 'Java');
    await textbox.fill(javaInput);
    await expectStack(page, javaInput);
    await expect(stack(page).locator('.st-exception')).toHaveText(['java.lang.IllegalStateException']);
    await expect(stack(page).locator('.st-methodName')).toHaveText([
      'com.example.Service.run',
      'com.example.Main.main',
    ]);
    await expect(stack(page).locator('.st-fileName')).toHaveText(['Service.java', 'Main.java']);
    await expect(stack(page).locator('.st-lineNumber')).toHaveText(['42', '12']);

    await textbox.fill('');
    await expectStack(page, '');
    await expect(page.getByRole('button', { name: 'Copy Formatted (Text)', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Download as PNG', exact: true })).toHaveCount(0);
  });

  test('accepts a JSON-quoted stack trace and clears the output when emptied', async ({ page }) => {
    await page.goto('/stacktrace-prettier');
    const jsInput = [
      'TypeError: broken',
      'at run (https://example.test/app.js:9:5)',
    ].join('\n');
    await chooseLanguage(page, 'Javascript');
    await input(page).fill(JSON.stringify(jsInput));
    await expectStack(page, jsInput);
    await expect(stack(page).locator('.st-methodName')).toHaveText(['run']);
    await expect(stack(page).locator('.st-fileName')).toHaveText(['https://example.test/app.js']);
    await expect(stack(page).locator('.st-lineNumber')).toHaveText(['9']);
    await expect(stack(page).locator('.st-column')).toHaveText(['5']);

    await input(page).fill('');
    await expectStack(page, '');
  });
});
