import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';
import { format as formatSQL } from 'sql-formatter';

const output = (page: Page) => page.getByTestId('area-content');

async function chooseCSelect(page: Page, label: string, option: string) {
  const trigger = page.getByText(label, { exact: true }).locator('..').locator('.c-select-input');
  await trigger.click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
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
    await expect.poll(async () => (await output(page).innerText()).replace(/\r/g, '').trim()).toBe(text);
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
      .poll(async () => (await output(page).innerText()).replace(/\r/g, '').trim())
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