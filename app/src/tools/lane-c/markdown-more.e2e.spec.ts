import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { type Locator, type Page, expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const join = (...lines: string[]) => lines.join('\n');

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim())
    .toBe(expected);
}

async function chooseCustomSelect(page: Page, nth: number, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
}

async function chooseNativeSelect(page: Page, select: Locator, option: string) {
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select.locator('.n-base-selection')).toContainText(option);
}

async function expectDownloadedText(page: Page, fileName: string, expected: string) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe(fileName);
  const path = await download.path();
  if (!path) {
    throw new Error(`Could not read downloaded ${fileName}`);
  }
  expect(await readFile(path, 'utf8')).toBe(expected);
}

test('html-to-markdown: converts with every heading and emphasis style, rich HTML, empty input and download', async ({
  page,
}) => {
  const tool = texts('html-to-markdown');
  await page.goto('/html-to-markdown');
  const input = page.getByPlaceholder(tool['placeholder-your-html-content']);
  const sample =
    '<h1>Main</h1><h2>Sub <em>em</em></h2><h3>Third</h3><p><em>italic</em> <i>also</i> <strong>bold</strong> <b>also bold</b></p>';
  await input.fill(sample);
  await shows(area(page), join('# Main', '', '## Sub *em*', '', '### Third', '', '*italic* *also* **bold** **also bold**'));

  const headingStyles = [
    [tool['label-hash'], 'hash'],
    [tool['label-underline'], 'underline'],
    [tool['label-surround-heading'], 'surround'],
  ] as const;
  const emphasisStyles = [
    [tool['label-asterisk'], '*'],
    [tool['label-underscore'], '_'],
    [tool['label-tilde'], '~'],
  ] as const;

  for (const [headingLabel, headingStyle] of headingStyles) {
    await chooseCustomSelect(page, 0, headingLabel);
    for (const [emphasisLabel, emphasisStyle] of emphasisStyles) {
      await chooseCustomSelect(page, 1, emphasisLabel);
      const bold = emphasisStyle === '*' ? '**' : emphasisStyle === '_' ? '__' : '~~';
      const paragraph = `${emphasisStyle}italic${emphasisStyle} ${emphasisStyle}also${emphasisStyle} ${bold}bold${bold} ${bold}also bold${bold}`;
      const h2 = `Sub ${emphasisStyle}em${emphasisStyle}`;
      const expected =
        headingStyle === 'hash'
          ? join('# Main', '', `## ${h2}`, '', '### Third', '', paragraph)
          : headingStyle === 'underline'
            ? join('Main', '====', '', h2, '-'.repeat(h2.length), '', '### Third', '', paragraph)
            : join('= Main =', '', `== ${h2} ==`, '', '=== Third ===', '', paragraph);
      await shows(area(page), expected);
    }
  }

  await chooseCustomSelect(page, 0, tool['label-hash']);
  await chooseCustomSelect(page, 1, tool['label-asterisk']);
  await input.fill(
    '<h2>Features</h2><p>Read <a href="https://example.com/docs">the docs</a> and <code>run()</code>.</p><ul><li>First</li><li>Second</li></ul><blockquote><p>Quoted <strong>line</strong></p></blockquote><pre><code class="language-js">const x = 1;\nconsole.log(x);</code></pre><hr><table><thead><tr><th align="left">Name</th><th align="right">Age</th></tr></thead><tbody><tr><td>Alice</td><td>7</td></tr></tbody></table>',
  );
  const rich = join(
    '## Features',
    '',
    'Read [the docs](https://example.com/docs) and `run()`.',
    '',
    '*   First',
    '*   Second',
    '',
    '> Quoted **line**',
    '',
    '    const x = 1;',
    '    console.log(x);',
    '',
    '* * *',
    '',
    '| Name | Age |',
    '| :-- | --: |',
    '| Alice | 7 |',
  );
  await shows(area(page), rich);
  await expectDownloadedText(page, 'output.md', rich);

  await input.fill('');
  await shows(area(page), '');
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);
});

async function pasteClipboard(page: Page, data: Record<string, string>, selection?: [number, number]) {
  await page.evaluate(
    ({ entries, selected }) => {
      const textarea = document.querySelector('textarea');
      if (!textarea) {
        throw new Error('Textarea not found');
      }
      textarea.focus();
      if (selected) {
        textarea.setSelectionRange(selected[0], selected[1]);
      }
      const transfer = new DataTransfer();
      for (const [type, value] of entries) {
        transfer.setData(type, value);
      }
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: transfer });
      textarea.dispatchEvent(event);
    },
    { entries: Object.entries(data), selected: selection },
  );
}

test('paste-as-markdown: pastes tables, links, images, HTML links and raw GFM without changing untouched input', async ({
  page,
}) => {
  const tool = texts('paste-as-markdown');
  await page.goto('/paste-as-markdown');
  const input = page.getByPlaceholder(tool['placeholder-paste-your-content-here']);
  await expect(input).toBeVisible();

  await pasteClipboard(page, {
    'text/html':
      '<meta charset="utf-8"><table><tr><th>Name</th><th>Note</th><th>Empty</th></tr><tr><td>Alice</td><td>a|b</td><td></td></tr><tr><td>Bob</td><td>line1\nline2</td><td>x</td></tr></table>',
    'text/plain': 'Name\tNote\tEmpty\nAlice\ta|b\t\nBob\tline1 line2\tx',
  });
  await expect(input).toHaveValue(
    join('', 'Name | Note | Empty', '-- | -- | --', 'Alice | a\\|b | \u00A0', 'Bob | line1 line2 | x', '', ''),
  );

  await input.fill('Hello world');
  await pasteClipboard(page, { 'text/plain': 'https://example.com/' }, [6, 11]);
  await expect(input).toHaveValue('Hello [world](https://example.com/)');

  await input.fill('Hello');
  await pasteClipboard(page, { 'text/plain': 'https://example.com/' }, [5, 5]);
  await expect(input).toHaveValue('Hello');

  await input.fill('');
  await pasteClipboard(page, {
    'text/uri-list': 'https://example.com/pic.png\r\nhttps://example.com/plain.txt',
  });
  await expect(input).toHaveValue(
    join('', '![](https://example.com/pic.png)', 'https://example.com/plain.txt'),
  );

  await input.fill('keep');
  await pasteClipboard(page, { 'text/uri-list': 'https://example.com/plain.txt' });
  await expect(input).toHaveValue('keep');

  await input.fill('');
  await pasteClipboard(page, {
    'text/plain': 'See docs',
    'text/html': '<meta charset="utf-8"><p>See <a href="https://example.com/docs">docs</a></p>',
  });
  await expect(input).toHaveValue('See [docs](https://example.com/docs)');

  await input.fill('');
  await pasteClipboard(page, { 'text/x-gfm': '# Raw **markdown**' });
  await expect(input).toHaveValue('# Raw **markdown**');

  await input.fill('@');
  await pasteClipboard(
    page,
    {
      'text/plain': 'See docs',
      'text/html': '<p>See <a href="https://example.com/docs">docs</a></p>',
    },
    [1, 1],
  );
  await expect(input).toHaveValue('@');
});

test('markdown-table-prettifier: prettifies aligned and compact tables, keeps other text and downloads output', async ({
  page,
}) => {
  const tool = texts('markdown-table-prettifier');
  await page.goto('/markdown-table-prettifier');
  const input = page.getByPlaceholder(tool['placeholder-your-markdown-table-to-prettify']);

  const cases = [
    [
      'hello|world\n-|-\nfoo|bar',
      join('hello | world', '------|------', 'foo   | bar'),
    ],
    [
      '| Name | Age |\n|:---|---:|\n| Alice | 7 |\n| Bob | 123 |',
      join('| Name  | Age |', '|:------|----:|', '| Alice |   7 |', '| Bob   | 123 |'),
    ],
    [
      '| A | B |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |',
      join('| A | B |', '|---|---|', '| 1 | 2 |', '| 3 | 4 |'),
    ],
    [
      '| Left | Center | Right |\n| :--- | :---: | ---: |\n| a | bb | ccc |\n| dddd | e | f |',
      join('| Left | Center | Right |', '|:-----|:------:|------:|', '| a    |   bb   |   ccc |', '| dddd |   e    |     f |'),
    ],
    [
      '| Name | Age |\n|:---|---:|\n| Alice | 7 |\n| Bob | 123 |\n\ntext\n\n| H1 | H2 |\n|---|---|\n| x | y |',
      join(
        '| Name  | Age |',
        '|:------|----:|',
        '| Alice |   7 |',
        '| Bob   | 123 |',
        '',
        'text',
        '',
        '| H1 | H2 |',
        '|----|----|',
        '| x  | y  |',
      ),
    ],
    ['plain text\nnot a table', join('plain text', 'not a table')],
    ['', ''],
  ] as const;

  for (const [source, expected] of cases) {
    await input.fill(source);
    await shows(area(page), expected);
  }

  await input.fill(cases[1][0]);
  await expectDownloadedText(page, 'output.md', cases[1][1]);
  await input.fill('');
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toHaveCount(0);
});

test('markdown-to-data: converts every format, types values, nests columns, downloads XLSX and rejects multiple tables', async ({
  page,
}) => {
  const tool = texts('markdown-to-data');
  const labels = texts('csv-to-data');
  const formatSelect = page
    .locator('.n-form-item')
    .filter({ hasText: 'Select output format:' })
    .locator('.n-select');
  const option = (label: string) => page.locator('.n-form-item').filter({ hasText: label }).locator('.n-checkbox');
  const convert = page.getByRole('button', { name: labels['tag-convert'], exact: true });
  const input = page.getByPlaceholder(tool['placeholder-your-markdown']);
  const table = '| name | age |\n| --- | --- |\n| Alice | 30 |\n| Bob | 25 |';

  await page.goto('/markdown-to-data');
  await expect(convert).toBeDisabled();
  await input.fill(table);
  await expect(convert).toBeEnabled();

  const jsonRows = {
    strings:
      '[\n  {\n    "name": "Alice",\n    "age": "30"\n  },\n  {\n    "name": "Bob",\n    "age": "25"\n  }\n]',
    typed: '[\n  {\n    "name": "Alice",\n    "age": 30\n  },\n  {\n    "name": "Bob",\n    "age": 25\n  }\n]',
  };

  const convertAndShow = async (expected: string) => {
    await convert.click();
    await shows(area(page), expected);
  };

  await convertAndShow(jsonRows.strings);

  await option('Typed Values').click();
  await convertAndShow(jsonRows.typed);

  await input.fill('| name | info.age |\n| --- | --- |\n| Alice | 30 |\n| Bob | 25 |');
  await option('Nestify').click();
  await convertAndShow(
    '[\n  {\n    "name": "Alice",\n    "info": {\n      "age": 30\n    }\n  },\n  {\n    "name": "Bob",\n    "info": {\n      "age": 25\n    }\n  }\n]',
  );

  await input.fill(table);
  await option('Typed Values').click();
  await option('Nestify').click();

  for (const [label, expected] of [
    ['JSON', jsonRows.strings],
    ['YAML', '- name: Alice\n  age: "30"\n- name: Bob\n  age: "25"'],
    ['CSV (comma)', '"name","age"\n"Alice","30"\n"Bob","25"'],
    ['CSV (semicolon)', '"name";"age"\n"Alice";"30"\n"Bob";"25"'],
    ['CSV (tab)', '"name"\t"age"\n"Alice"\t"30"\n"Bob"\t"25"'],
    ['Markdown', '| name | age |\n| --- | --- |\n| Alice | 30 |\n| Bob | 25 |'],
    ['XML', '<root><name>Alice</name><age>30</age></root><root><name>Bob</name><age>25</age></root>'],
  ] as const) {
    await chooseNativeSelect(page, formatSelect, label);
    await convertAndShow(expected);
  }

  await chooseNativeSelect(page, formatSelect, 'SQL INSERT');
  const tableName = page.getByLabel('Table Name:', { exact: true });
  await tableName.fill('people');
  await convertAndShow(
    "INSERT INTO people (name, age) VALUES ('Alice', '30');\nINSERT INTO people (name, age) VALUES ('Bob', '25');",
  );

  await chooseNativeSelect(page, formatSelect, 'XLSX');
  const [download] = await Promise.all([page.waitForEvent('download'), convert.click()]);
  expect(download.suggestedFilename()).toBe('people.xlsx');
  await expect(area(page)).toHaveCount(0);

  await input.fill(`${table}\n\n${table}`);
  await convert.click();
  await expect(page.locator('.c-alert')).toHaveText('Error: Cannot convert multiple tables at once');
});

test('markdown-to-docx: refuses empty input and downloads a Word document with exact text, styles, links, lists and tables', async ({
  page,
}) => {
  const tool = texts('markdown-to-docx');
  await page.goto('/markdown-to-docx');
  const input = page.getByPlaceholder(tool['placeholder-put-your-markdown-content-here']);
  const convert = page.getByRole('button', { name: tool['tag-convert-to-docx-word'], exact: true });

  await expect(convert).toBeDisabled();
  await input.fill('   \n  ');
  await expect(convert).toBeDisabled();

  await input.fill(
    '# Release Notes\n\nA paragraph with **bold**, *italic*, `code`, ~~strike~~ and [docs](https://example.com/docs).\n\n## Details\n\n- First item\n- Second item\n\n1. Ordered one\n\n| Name | Age |\n| --- | --- |\n| Alice | 30 |\n\n```js\nconst x = 1;\n```',
  );
  await expect(convert).toBeEnabled();

  const [download] = await Promise.all([page.waitForEvent('download'), convert.click()]);
  expect(download.suggestedFilename()).toBe('document.docx');
  const path = await download.path();
  if (!path) {
    throw new Error('Could not read downloaded document.docx');
  }

  const zip = await JSZip.loadAsync(await readFile(path));
  const documentXml = await zip.file('word/document.xml')?.async('string');
  const relationshipXml = await zip.file('word/_rels/document.xml.rels')?.async('string');
  const numberingXml = await zip.file('word/numbering.xml')?.async('string');
  expect(documentXml).toBeTruthy();
  expect(relationshipXml).toBeTruthy();
  expect(numberingXml).toBeTruthy();

  const textRuns = [...documentXml!.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)]
    .map((match) => match[1].trim())
    .filter(Boolean);
  expect(textRuns).toEqual([
    'Release Notes',
    'A paragraph with',
    'bold',
    ',',
    'italic',
    ',',
    'code',
    ',',
    'strike',
    'and',
    'docs',
    '.',
    'Details',
    'First item',
    'Second item',
    'Ordered one',
    'Name',
    'Age',
    'Alice',
    '30',
    'const x = 1;',
  ]);

  for (const pattern of [
    /<w:pStyle w:val="MdHeading1"\s*\/>/,
    /<w:pStyle w:val="MdHeading2"\s*\/>/,
    /<w:pStyle w:val="MdParagraph"\s*\/>/,
    /<w:pStyle w:val="MdListItem"\s*\/>/,
    /<w:pStyle w:val="MdCode"\s*\/>/,
    /<w:pStyle w:val="MdTableHeader"\s*\/>/,
    /<w:pStyle w:val="MdTableCell"\s*\/>/,
    /<w:tbl>/,
    /<w:tblStyle w:val="MdTable"\s*\/>/,
    /<w:b\s*\/>/,
    /<w:i\s*\/>/,
    /<w:u w:val="single"\s*\/>/,
    /<w:strike\s*\/>/,
    /<w:hyperlink [^>]*r:id="/,
  ]) {
    expect(documentXml).toMatch(pattern);
  }
  expect(relationshipXml).toContain('Target="https://example.com/docs"');
  expect(relationshipXml).toContain('TargetMode="External"');
  expect(numberingXml).toContain('w:val="bullet"');
  expect(numberingXml).toContain('w:val="decimal"');
});

const LOREM_DEFAULT = join(
  '> No, simul choro senserit at qui! In eam `copiosae`!',
  '> Ea, autem `partem` vim id? Lorem *ipsum* dolor sit!',
  '> Tincidunt! Has in **vidisse** convenire. Vis deleniti.',
  '',
  '```json',
  '{',
  '  "id": 42,',
  '  "name": "ipsum",',
  '  "active": true',
  '}',
  '```',
  '',
  '* No, simul choro senserit *at* *qui!* In eam!',
  '* Copiosae *efficiendi,* vis iuvaret nominati cu. In mel!',
  '+ [autem](https://example.com/autem) partem vim id? Lorem ipsum dolor.',
  '- Eam copiosae efficiendi, vis *iuvaret* nominati cu. In eam **copiosae**!',
  '* Has in vidisse convenire. `Vis`!',
  '+ Vidisse convenire. **Vis** [deleniti](https://example.com/deleniti) **rationibus** *definiebas* ea, autem partem!',
  '- Vis iuvaret `nominati` cu. In mel possit tincidunt! Has in!',
  '',
  '# Ea, Has Vis',
  '',
  'Dolor sit *amet,* unum corrumpit **ea**! Tincidunt! [Has](https://example.com/Has) in vidisse convenire. Vis **deleniti** rationibus definiebas ea, autem partem vim id? Lorem! Vim id? Lorem *ipsum* [dolor](https://example.com/dolor) sit amet, unum corrumpit! At *qui!* In eam copiosae efficiendi,. Senserit at qui! [In](https://example.com/In) eam copiosae *efficiendi,* *vis* iuvaret nominati cu. In mel possit tincidunt! Has!',
  '',
  '# Choro Has Latine',
  '',
  'Corrumpit ea [mei,](https://example.com/mei,) has latine instructior no, simul choro senserit. Senserit at qui! **In** eam copiosae efficiendi, *vis*! Mel possit tincidunt! *`Has`* in *vidisse* `convenire.` **Vis** deleniti rationibus definiebas ea,.',
  '',
  '> Eam copiosae [efficiendi,](https://example.com/efficiendi,) vis iuvaret nominati cu.!',
  '',
  '> Lorem *ipsum* dolor sit amet, unum corrumpit!',
  '> Choro senserit at qui! **In** mel **possit**!',
  '',
  '# Instructior Vis Tincidunt!',
  '',
  '[at](https://example.com/at) qui! In eam copiosae efficiendi, vis iuvaret. [vis](https://example.com/vis) iuvaret nominati [cu.](https://example.com/cu.) In eam copiosae efficiendi, vis iuvaret [nominati](https://example.com/nominati) cu. [In](https://example.com/In) mel possit tincidunt!! Amet, **unum** corrumpit ea mei, has latine instructior no,?!',
  '',
  '> Vim **id?** Lorem ipsum dolor sit.',
  '> Has *latine* instructior no, simul `choro` senserit.',
  '> Corrumpit ea [**mei,**](https://example.com/**mei,**) has *latine* instructior!',
  '',
  '# Qui! In Deleniti',
  '',
  '[mel](https://example.com/mel) *possit* tincidunt! Has in vidisse convenire. Vis deleniti *rationibus* definiebas?! No, simul *choro* senserit at qui! In `mel` possit. Mei, [has](https://example.com/has) latine instructior no, simul choro senserit at *qui!* In *eam* [copiosae](https://example.com/copiosae) efficiendi, *vis* iuvaret. Definiebas ea, autem partem **vim** [id?](https://example.com/id?)!',
  '',
  '```csharp',
  'public class Hello {',
  '  public static void Main() {',
  '    Console.WriteLine("Hello lorem");',
  '  }',
  '}',
  '```',
  '',
  '# Partem Has Corrumpit',
  '',
  '`choro` `senserit` at qui! In eam copiosae efficiendi, *vis* iuvaret nominati cu. In eam copiosae. Iuvaret nominati cu. In mel *possit* tincidunt! Has **`in`** vidisse convenire. *Vis* [deleniti](https://example.com/deleniti) [*rationibus*](https://example.com/*rationibus*) definiebas! Ea mei, has **latine** instructior no, simul choro senserit at. Possit tincidunt! Has in vidisse convenire. Vis deleniti rationibus definiebas ea, autem. **choro** [*senserit*](https://example.com/*senserit*) at *qui!* In eam copiosae efficiendi, *vis* iuvaret.',
  '',
  '[lorem]: https://example.com/lorem',
  '',
  '[ipsum]: https://example.com/ipsum',
);
const LOREM_ALL6 = join(
  '> No, simul choro senserit at qui! In eam `copiosae`!',
  '> Ea, autem `partem` vim id? Lorem *ipsum* dolor sit!',
  '> Tincidunt! Has in **vidisse** convenire. Vis deleniti.',
  '',
  '```json',
  '{',
  '  "id": 42,',
  '  "name": "ipsum",',
  '  "active": true',
  '}',
  '```',
  '',
  '* No, simul choro senserit *at* *qui!* In eam!',
  '* Copiosae *efficiendi,* vis iuvaret nominati cu. In mel!',
  '+ [autem](https://example.com/autem) partem vim id? Lorem ipsum dolor.',
  '- Eam copiosae efficiendi, vis *iuvaret* nominati cu. In eam **copiosae**!',
  '* Has in vidisse convenire. `Vis`!',
  '+ Vidisse convenire. **Vis** [deleniti](https://example.com/deleniti) **rationibus** *definiebas* ea, autem partem!',
  '- Vis iuvaret `nominati` cu. In mel possit tincidunt! Has in!',
  '',
  '# Ea, Has Vis',
  '',
  'Dolor sit *amet,* unum corrumpit **ea**! Tincidunt! [Has](https://example.com/Has) in vidisse convenire. Vis **deleniti** rationibus definiebas ea, autem partem vim id? Lorem! Vim id? Lorem *ipsum* [dolor](https://example.com/dolor) sit amet, unum corrumpit!',
  '',
  '# At Sit Latine',
  '',
  'Deleniti rationibus definiebas ea, autem partem vim.',
  '',
  '```python',
  'def greet(name):',
  '    print(f"Hello {name}")',
  '',
  'for n in ["lorem", "ipsum"]:',
  '    greet(n)',
  '```',
);
const LOREM_EMPHASIS = join(
  'No, simul choro senserit at qui! In mel possit tincidunt! Has. Vis deleniti rationibus definiebas ea, autem partem *vim* id? Lorem ipsum dolor sit amet,!',
  '',
  'Lorem ipsum dolor *sit* *amet,* unum corrumpit ea mei, has *latine* instructior no,!',
  '',
  'In eam copiosae efficiendi, vis iuvaret nominati cu. In mel possit tincidunt! Has in vidisse convenire.!',
);
const LOREM_STRONG = join(
  'No, simul choro senserit at qui! In mel possit tincidunt! Has. Vis deleniti rationibus definiebas ea, autem partem **vim** id? Lorem ipsum dolor sit amet,!',
  '',
  'Lorem ipsum dolor sit **amet,** unum corrumpit ea mei, has latine instructior no,!',
  '',
  'In eam copiosae efficiendi, vis iuvaret nominati cu. In mel possit tincidunt! Has in vidisse convenire.!',
);
const LOREM_LINKS = join(
  'No, simul choro senserit at qui! In mel possit tincidunt! Has. Vis deleniti rationibus definiebas ea, autem partem [vim](https://example.com/vim) id? Lorem ipsum dolor sit amet,!',
  '',
  'Lorem ipsum dolor sit [amet,](https://example.com/amet,) unum corrumpit ea mei, has latine instructior no,!',
  '',
  'In eam copiosae efficiendi, vis iuvaret nominati cu. In mel possit tincidunt! Has in vidisse convenire.!',
);
const LOREM_INLINECODE = join(
  'No, simul choro senserit at qui! In mel possit tincidunt! Has. Vis deleniti rationibus definiebas ea, autem partem `vim` id? Lorem ipsum dolor sit amet,!',
  '',
  'Lorem ipsum dolor sit `amet,` unum corrumpit ea mei, has latine instructior no,!',
  '',
  'In eam copiosae efficiendi, vis iuvaret nominati cu. In mel possit tincidunt! Has in vidisse convenire.!',
);
const LOREM_HEADER_ATX = join(
  '# Rationibus Efficiendi, No,',
  '',
  'Vis deleniti rationibus definiebas ea, autem partem vim id? Lorem ipsum dolor sit amet, unum corrumpit!',
);
const LOREM_HEADER_SETEXT = join(
  'Rationibus Efficiendi, No,',
  '==========================',
  '',
  'Vis deleniti rationibus definiebas ea, autem partem vim id? Lorem ipsum dolor sit amet, unum corrumpit!',
);
const LOREM_LIST_UNORDERED = join(
  '* Choro senserit at qui! In mel possit tincidunt! Has in!',
  '+ Deleniti rationibus definiebas ea, autem partem vim id? Lorem.',
  '* No, simul choro senserit at.',
  '- Tincidunt! Has in vidisse convenire. Vis deleniti rationibus definiebas ea,!',
  '* Possit tincidunt! Has in!',
  '* Lorem ipsum dolor sit amet,!',
  '* Definiebas ea, autem partem vim id? Lorem ipsum dolor!',
);
const LOREM_LIST_ORDERED = join(
  '1. No, simul choro senserit at qui! In!',
  '2. Has latine instructior no, simul choro senserit at.',
  '3. Vim id? Lorem ipsum dolor sit amet,.',
  '4. Mel possit tincidunt! Has in vidisse?!',
  '5. Tincidunt! Has in vidisse convenire. Vis deleniti rationibus definiebas ea,!',
  '6. Amet, unum corrumpit ea mei, has latine instructior.',
  '7. Lorem ipsum dolor sit amet,!',
);
const LOREM_CODE = join(
  '```python',
  'def greet(name):',
  '    print(f"Hello {name}")',
  '',
  'for n in ["lorem", "ipsum"]:',
  '    greet(n)',
  '```',
);
const LOREM_QUOTE = join(
  '> No, simul choro senserit at qui! In mel possit.',
  '> Efficiendi, vis iuvaret nominati cu. In mel possit tincidunt!.',
  '> Vis deleniti rationibus definiebas ea, autem partem vim id? Lorem ipsum.',
);
const LOREM_FRENCH =
  'Nam \u00earos \u00e2udiam, fabulas op\u00f4rt\u00e9at r\u00e8f\u00ebrr\u00ebnt\u00fbr m\u00e9l \u00e9x. T\u00eb ius gr\u00e2eco. Ius gr\u00e2eco scrib\u00e9ntur, \u00eba adhuc pos\u00efd\u00f4nium est? C\u00f4rpor\u00e0 vol\u00f9ptatum ad nam, m\u00ebl f\u00earri?!';

test('markdown-lorem-ipsum: generates exact control, inline, block, language and print/download output', async ({ page }) => {
  const tool = texts('markdown-lorem-ipsum');
  await page.goto('/markdown-lorem-ipsum');

  const numberInput = (label: string) =>
    page.locator('.n-form-item').filter({ hasText: label }).locator('.n-input-number input');
  const setNumber = async (label: string, value: string) => {
    const input = numberInput(label);
    await expect(input).toHaveCount(1);
    await input.fill(value);
    await input.press('Enter');
    await expect(input).toHaveValue(value);
  };
  const setChecked = async (label: string, checked: boolean) => {
    const checkbox = page.getByRole('checkbox', { name: label, exact: true });
    await expect(checkbox).toHaveCount(1);
    if ((await checkbox.getAttribute('aria-checked')) !== String(checked)) {
      await checkbox.click();
    }
    await expect(checkbox).toHaveAttribute('aria-checked', String(checked));
  };
  const generate = page.getByRole('button', { name: tool['tag-generate'], exact: true });
  await expect(generate).toBeVisible();
  const generateAndShow = async (expected: string) => {
    await page.evaluate(() => {
      const state = window as unknown as { __originalRandom?: () => number };
      state.__originalRandom = Math.random;
      let calls = 0;
      Math.random = () => {
        calls += 1;
        return calls === 1 ? 0.5 : (0.123456 + calls * 0.001) % 0.9;
      };
    });
    await generate.click();
    await page.evaluate(() => {
      const state = window as unknown as { __originalRandom?: () => number };
      if (state.__originalRandom) {
        Math.random = state.__originalRandom;
      }
    });
    await shows(area(page), expected);
  };

  await generateAndShow(LOREM_DEFAULT);

  await setNumber(tool['label-blocks'], '6');
  await setNumber(tool['label-sentences-per-paragraph'], '2');
  await generateAndShow(LOREM_ALL6);

  await setNumber(tool['label-blocks'], '3');
  await setNumber(tool['label-sentences-per-paragraph'], '1');
  for (const block of [tool['tag-headers'], tool['tag-lists'], tool['tag-code'], tool['tag-quotes']]) {
    await setChecked(block, false);
  }
  for (const inline of [tool['tag-strong'], tool['tag-links'], tool['tag-inline-code']]) {
    await setChecked(inline, false);
  }
  await generateAndShow(LOREM_EMPHASIS);
  await setChecked(tool['tag-emphasis'], false);
  await setChecked(tool['tag-strong'], true);
  await generateAndShow(LOREM_STRONG);
  await setChecked(tool['tag-strong'], false);
  await setChecked(tool['tag-links'], true);
  await generateAndShow(LOREM_LINKS);
  await setChecked(tool['tag-links'], false);
  await setChecked(tool['tag-inline-code'], true);
  await generateAndShow(LOREM_INLINECODE);

  await setChecked(tool['tag-inline-code'], false);
  await setNumber(tool['label-blocks'], '1');
  await setNumber(tool['label-sentences-per-paragraph'], '1');
  await setChecked(tool['tag-headers'], true);
  await setNumber(tool['label-headers'], '1');
  await generateAndShow(LOREM_HEADER_ATX);

  const headerStyle = page.locator('.n-form-item').filter({ hasText: tool['label-header-style'] }).locator('.n-select');
  await chooseNativeSelect(page, headerStyle, tool['label-setext']);
  await generateAndShow(LOREM_HEADER_SETEXT);

  await setChecked(tool['tag-headers'], false);
  await setChecked(tool['tag-lists'], true);
  await setNumber(tool['label-lists'], '1');
  await generateAndShow(LOREM_LIST_UNORDERED);

  const listStyle = page.locator('.n-form-item').filter({ hasText: tool['label-list-style'] }).locator('.n-select');
  await chooseNativeSelect(page, listStyle, tool['label-ordered-1-2-3']);
  await generateAndShow(LOREM_LIST_ORDERED);

  await setChecked(tool['tag-lists'], false);
  await setChecked(tool['tag-code'], true);
  await setNumber(tool['label-code'], '1');
  await generateAndShow(LOREM_CODE);

  await setChecked(tool['tag-code'], false);
  await setChecked(tool['tag-quotes'], true);
  await setNumber(tool['label-quotes'], '1');
  await generateAndShow(LOREM_QUOTE);

  await setChecked(tool['tag-quotes'], false);
  const languageSelect = page.locator('.c-select');
  await languageSelect.locator('.c-select-input').click();
  const search = languageSelect.locator('.search-input');
  await expect(search).toBeVisible();
  await search.fill('French');
  const frenchOption = page.locator('.c-select-dropdown-option:visible').getByText('French', { exact: true });
  await expect(frenchOption).toHaveCount(1);
  await frenchOption.click();
  await expect(languageSelect.locator('.c-select-input')).toContainText('French');
  await generateAndShow(LOREM_FRENCH);

  await expectDownloadedText(page, 'lorem.md', LOREM_FRENCH);

  await page.evaluate(() => {
    const state = window as unknown as { __printed: { html: string; printed: boolean } };
    state.__printed = { html: '', printed: false };
    window.open = () =>
      ({
        document: {
          body: {
            set innerHTML(value: string) {
              state.__printed.html = value;
            },
          },
        },
        print: () => {
          state.__printed.printed = true;
        },
      }) as unknown as Window;
  });
  await page
    .getByRole('button', { name: tool['tag-print-ie-use-a-pdf-printer-to-get-a-pdf-file'], exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __printed: { html: string } }).__printed.html))
    .toBe(`<p>${LOREM_FRENCH}</p>\n`);
  expect(await page.evaluate(() => (window as unknown as { __printed: { printed: boolean } }).__printed.printed)).toBe(
    true,
  );
});

test('markdown-editor: renders and edits Markdown and toggles preview, preview only and HTML preview', async ({ page }) => {
  await page.goto('/markdown-editor');
  const preview = page.locator('.md-editor-preview');
  const previewButton = page.locator('button.md-editor-toolbar-item[aria-label="preview"]');
  const previewOnlyButton = page.locator('button.md-editor-toolbar-item[aria-label="preview only"]');
  const htmlPreviewButton = page.locator('button.md-editor-toolbar-item[aria-label="html preview"]');

  await expect(preview).toBeVisible();
  await expect(preview.locator('p')).toHaveText('Sample formatted text');
  await expect(preview.locator('em')).toHaveText(['formatted', 'text']);
  await expect(page.locator('.md-editor-input-wrapper')).toBeVisible();
  await expect(page.locator('.md-editor-preview-wrapper')).toHaveCount(1);
  await expect(previewButton).toHaveClass(/md-editor-toolbar-active/);
  await expect(previewOnlyButton).not.toHaveClass(/md-editor-toolbar-active/);
  await expect(htmlPreviewButton).not.toHaveClass(/md-editor-toolbar-active/);

  const editor = page.locator('.md-editor-input-wrapper .cm-content');
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText('# Title\n\n**bold** and [link](https://example.com)');
  await expect.poll(async () => (await preview.locator('h1').count())).toBe(1);
  await expect(preview.locator('h1')).toHaveText('Title');
  await expect(preview.locator('strong')).toHaveText('bold');
  await expect(preview.locator('a')).toHaveText('link');
  await expect(preview.locator('a')).toHaveAttribute('href', 'https://example.com');

  await previewButton.click();
  await expect(preview).toHaveCount(0);
  await expect(previewButton).not.toHaveClass(/md-editor-toolbar-active/);
  await expect(page.locator('.md-editor-input-wrapper')).toBeVisible();

  await previewButton.click();
  await expect(preview).toBeVisible();
  await expect(await pathPreview(preview)).toBe('Title\nbold and link');
  await expect(previewButton).toHaveClass(/md-editor-toolbar-active/);

  await previewOnlyButton.click();
  await expect(preview).toBeVisible();
  await expect(page.locator('.md-editor-input-wrapper')).toBeHidden();
  await expect(previewOnlyButton).toHaveClass(/md-editor-toolbar-active/);

  await previewOnlyButton.click();
  await expect(page.locator('.md-editor-preview-wrapper')).toBeVisible();
  await expect(page.locator('.md-editor-input-wrapper')).toBeVisible();
  await expect(previewOnlyButton).not.toHaveClass(/md-editor-toolbar-active/);

  await htmlPreviewButton.click();
  await expect(htmlPreviewButton).toHaveClass(/md-editor-toolbar-active/);
  await expect(preview).toHaveCount(0);
  const html = page.locator('.md-editor-html');
  await expect(html).toBeVisible();
  await expect(html).toContainText('<h1');
  await expect(html).toContainText('Title</h1>');
  await expect(html).toContainText('<strong>bold</strong>');
  await expect(html).toContainText('href="https://example.com"');

  await htmlPreviewButton.click();
  await expect(htmlPreviewButton).not.toHaveClass(/md-editor-toolbar-active/);
  await expect(page.locator('.md-editor-html-wrapper')).toHaveCount(0);
  await previewButton.click();
  await expect(preview).toBeVisible();
});

function pathPreview(preview: Locator) {
  return preview.evaluate((element) => {
    const heading = element.querySelector('h1')?.textContent ?? '';
    const paragraph = element.querySelector('p')?.textContent ?? '';
    return `${heading}\n${paragraph}`;
  });
}

test('markdown-diff: edits both sides with exact decorations and renders exact previews in both modes', async ({ page }) => {
  await page.goto('/markdown-diff');
  await expect(page).toHaveTitle('Markdown Diff - Virki OS');

  const editors = page.locator(
    '.monaco-diff-editor .editor.original .monaco-editor, .monaco-diff-editor .editor.modified .monaco-editor',
  );
  const diffDecorations = page.locator(
    '.monaco-diff-editor .char-insert, .monaco-diff-editor .char-delete, .monaco-diff-editor .line-insert, .monaco-diff-editor .line-delete',
  );
  const replaceSide = async (side: number, value: string) => {
    const editor = editors.nth(side);
    await expect(editor.locator('.view-lines')).toBeVisible();
    await editor.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(value);
    await expect
      .poll(async () => (await editor.locator('.view-line').allInnerTexts()).join('\n').replace(/\u00a0/g, ' '))
      .toBe(value);
  };

  await expect(editors).toHaveCount(2);
  await expect.poll(() => diffDecorations.count()).toBeGreaterThan(0);

  await page.getByTestId('preview').click();
  const source = page.getByTestId('source-markdown-preview');
  const modified = page.getByTestId('modified-markdown-preview');
  await expect(source.locator('h1')).toHaveText('Release notes');
  await expect(source.locator('h2')).toHaveText(['Added', 'Fixed', 'Plugin support']);
  await expect(source.locator('li')).toHaveText([
    'JSON export for reports',
    'Keyboard shortcuts for navigation',
    'Markdown table previews',
    'Preserve whitespace in code blocks',
  ]);
  await expect(source.locator('table th')).toHaveText(['user', 'host', 'plugin']);
  await expect(source.locator('table tbody tr')).toHaveCount(3);
  await expect(source.locator('table tbody tr').first().locator('td')).toHaveText([
    'mysql.infoschema',
    'localhost',
    'caching_sha2_password',
  ]);
  await expect(source.locator('code').last()).toHaveText('inline code');

  await expect(modified.locator('h1')).toHaveText('Release notes');
  await expect(modified.locator('h2')).toHaveText(['Added', 'Fixed', 'Plugin support']);
  await expect(modified.locator('li')).toHaveText([
    'JSON and CSV export for reports',
    'Keyboard shortcuts for navigation',
    'Dark mode support for charts',
    'Markdown table previews',
    'Preserve whitespace in fenced code blocks',
  ]);
  await expect
    .poll(async () => (await modified.locator('pre code').innerText()).trim())
    .toBe('select user, host, plugin\nfrom mysql.user;');
  await expect(modified.locator('table tbody tr')).toHaveCount(2);
  await expect(modified.locator('table tbody tr').first().locator('td')).toHaveText([
    'mysql.session',
    'localhost',
    'caching_sha2_password',
  ]);

  await page.getByTestId('code').click();
  await expect(editors).toHaveCount(2);
  await replaceSide(0, '# Same\n\nAlpha **bold**');
  await replaceSide(1, '# Same\n\nAlpha **bold**');
  await expect.poll(() => diffDecorations.count()).toBe(0);

  await replaceSide(1, '# Same\n\nAlpha **bold**\n\nAdded');
  await expect.poll(() => diffDecorations.count()).toBeGreaterThan(0);
  await expect(editors.nth(0).locator('.view-line').last()).toHaveText('Alpha **bold**');
  await expect(editors.nth(1).locator('.view-line').last()).toHaveText('Added');

  await page.getByTestId('preview').click();
  const updatedSource = page.getByTestId('source-markdown-preview');
  const updatedModified = page.getByTestId('modified-markdown-preview');
  await expect(updatedSource.locator('h1')).toHaveText('Same');
  await expect(updatedSource.locator('strong')).toHaveText('bold');
  await expect(updatedSource.locator('p')).toHaveText(['Alpha bold']);
  await expect(updatedModified.locator('h1')).toHaveText('Same');
  await expect(updatedModified.locator('strong')).toHaveText('bold');
  await expect(updatedModified.locator('p')).toHaveText(['Alpha bold', 'Added']);
});