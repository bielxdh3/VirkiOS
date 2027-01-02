import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import figlet, { type FontName } from 'figlet';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['ascii-text-drawer'];

const unavailableFontAssets = new Set([
  'ANSI Regular',
  'BlurVision ASCII',
  'Cosmike2',
  'DiamFont',
  'Pagga',
  'RubiFont',
  'Shaded Blocky',
]);

const fontOptions = readdirSync('public/figlet-fonts')
  .filter((file) => file.endsWith('.flf'))
  .map((file) => file.slice(0, -4))
  .filter((font) => !unavailableFontAssets.has(font))
  .sort();

figlet.defaults({ fontPath: resolve('public/figlet-fonts') });

type EscapeMode =
  | 'none'
  | 'default'
  | 'backslash-double'
  | 'backslash-single'
  | 'csharp'
  | 'verbatim'
  | 'interpolated'
  | 'html'
  | 'vbnet'
  | 'sql';

interface LanguageFormat {
  id: string;
  label: string;
  begin?: string;
  end?: string;
  prefix?: string;
  suffix?: string;
  startQuote?: string;
  endQuote?: string;
  suffixEol?: string;
  escape?: EscapeMode;
}

const languageFormats: LanguageFormat[] = [
  { id: 'raw', label: 'Raw Text' },
  { id: 'bash', label: 'Bash', prefix: 'echo ', startQuote: '"', escape: 'backslash-double' },
  { id: 'pwsh', label: 'PowerShell', prefix: 'Write-Output ', startQuote: '"', escape: 'backslash-single' },
  {
    id: 'c',
    label: 'C',
    begin: '#include <stdio.h>\n',
    prefix: 'printf(',
    suffix: ');',
    startQuote: '"',
    suffixEol: '\\n',
    escape: 'default',
  },
  {
    id: 'cpp',
    label: 'C++',
    begin: '#include <iostream>\n',
    prefix: 'std::cout << ',
    suffix: ';',
    startQuote: '"',
    suffixEol: '\\n',
    escape: 'default',
  },
  {
    id: 'csharp',
    label: 'C#',
    begin: 'using System;\n',
    prefix: 'Console.WriteLine(',
    suffix: ');',
    startQuote: '"',
    escape: 'csharp',
  },
  {
    id: 'csharp_verb',
    label: 'C# (Verbatim)',
    begin: 'using System;\n',
    prefix: 'Console.WriteLine(',
    suffix: ');',
    startQuote: '@"',
    endQuote: '"',
    escape: 'verbatim',
  },
  {
    id: 'csharp_interf',
    label: 'C# (Interpolated)',
    begin: 'using System;\n',
    prefix: 'Console.WriteLine(',
    suffix: ');',
    startQuote: '$"',
    endQuote: '"',
    escape: 'interpolated',
  },
  {
    id: 'csharp_raw',
    label: 'C# (Raw)',
    begin: 'using System;\n',
    prefix: 'Console.WriteLine(',
    suffix: ');',
    startQuote: '"""',
    escape: 'none',
  },
  { id: 'vbnet', label: 'VB.Net', prefix: 'Console.WriteLine(', suffix: ')', startQuote: '"', escape: 'vbnet' },
  { id: 'node', label: 'Node.js', prefix: 'console.log(', suffix: ');', startQuote: '"', escape: 'default' },
  { id: 'python', label: 'Python', prefix: 'print(', suffix: ')', startQuote: '"', escape: 'backslash-double' },
  { id: 'html', label: 'HTML', begin: '<pre>\n', end: '\n</pre>', escape: 'html' },
  { id: 'rust', label: 'Rust', prefix: 'println!(', suffix: ');', startQuote: '"', escape: 'default' },
  { id: 'go', label: 'Go', begin: 'import "fmt"\n', prefix: 'fmt.Println(', suffix: ')', startQuote: '"', escape: 'default' },
  { id: 'ruby', label: 'Ruby', prefix: 'puts ', startQuote: '"', escape: 'default' },
  {
    id: 'php',
    label: 'PHP',
    begin: '<?php\n',
    end: '\n?>',
    prefix: 'echo ',
    suffix: ';',
    startQuote: '"',
    suffixEol: '\\n',
    escape: 'default',
  },
  { id: 'swift', label: 'Swift', prefix: 'print(', suffix: ')', startQuote: '"', escape: 'default' },
  { id: 'kotlin', label: 'Kotlin', prefix: 'println(', suffix: ')', startQuote: '"', escape: 'default' },
  { id: 'sql', label: 'SQL', prefix: 'SELECT ', startQuote: "'", suffixEol: '\\n', escape: 'sql' },
  { id: 'java', label: 'Java', prefix: 'System.out.println(', suffix: ');', startQuote: '"', escape: 'default' },
];

function figletText(text: string, font: string, width = 80) {
  return new Promise<string>((resolveText, reject) => {
    figlet.text(text, { font: font as FontName, width, whitespaceBreak: true }, (error, output) => {
      if (error) {
        reject(error);
        return;
      }

      resolveText(output ?? '');
    });
  });
}

function escapeLanguageLine(value: string, mode: EscapeMode = 'none') {
  if (mode === 'default') {
    return value.replace(/[\\'"]/g, (character) => `\\${character}`);
  }
  if (mode === 'backslash-double') {
    return value.replace(/[\\"]/g, (character) => `\\${character}`);
  }
  if (mode === 'backslash-single') {
    return value.replace(/[\\']/g, (character) => `\\${character}`);
  }
  if (mode === 'csharp') {
    return value.replace(/[\\"]/g, (character) => `\\${character}`).replace(/\t/g, '\\t');
  }
  if (mode === 'verbatim') {
    return value.replace(/"/g, '""').replace(/\t/g, '\\t');
  }
  if (mode === 'interpolated') {
    return value.replace(/[{}]/g, (character) => character + character).replace(/\t/g, '\\t');
  }
  if (mode === 'html') {
    return value.replace(/[<>&'"]/g, (character) => {
      const entities: Record<string, string> = {
        '<': '&lt;',
        '>': '&gt;',
        '&': '&amp;',
        "'": '&apos;',
        '"': '&quot;',
      };
      return entities[character];
    });
  }
  if (mode === 'vbnet') {
    return value.replace(/"/g, '""');
  }
  if (mode === 'sql') {
    return value.replace(/'/g, "''");
  }

  return value;
}

function expectedLanguageOutput(raw: string, format: LanguageFormat) {
  if (format.id === 'raw') {
    return raw;
  }

  return (
    (format.begin ?? '') +
    raw
      .split('\n')
      .map((line) => {
        const startQuote = format.startQuote ?? '';
        const endQuote = format.endQuote ?? startQuote;
        return (
          (format.prefix ?? '') +
          startQuote +
          escapeLanguageLine(line, format.escape) +
          (format.suffixEol ?? '') +
          endQuote +
          (format.suffix ?? '')
        );
      })
      .join('\n') +
    (format.end ?? '')
  );
}

async function selectOption(page: Page, index: number, label: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  const select = page.locator('.c-select-input').nth(index);
  await select.click();
  await select.locator('input.search-input').fill(label);
  const option = page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(select).toContainText(label);
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
}

async function expectOutput(page: Page, expected: string, message = 'ASCII output') {
  const output = page.getByTestId('area-content');
  await expect.poll(() => output.textContent(), { message }).toBe(expected);
}

test('ascii-text-drawer: every offered font renders its exact FIGlet output', async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto('/ascii-text-drawer');
  await page.getByPlaceholder(tool.placeholder, { exact: true }).fill('A');

  const standardA = await figletText('A', 'Standard');
  await expectOutput(page, standardA);

  const fontSelect = page.locator('.c-select-input').nth(1);
  await fontSelect.click();
  const actualFonts = (await page.locator('.c-select-dropdown-option:visible').allTextContents())
    .map((font) => font.trim())
    .sort();
  expect(actualFonts).toEqual(fontOptions);
  await fontSelect.click();

  for (const font of fontOptions) {
    await selectOption(page, 1, font);
    await expectOutput(page, await figletText('A', font), `ASCII output for ${font}`);
  }
});

test('ascii-text-drawer: every language output format preserves exact ASCII art', async ({ page }) => {
  await page.goto('/ascii-text-drawer');
  await page.getByPlaceholder(tool.placeholder, { exact: true }).fill('A');
  await selectOption(page, 1, '1Row');

  const languageSelect = page.locator('.c-select-input').first();
  await languageSelect.click();
  const actualLanguages = (await page.locator('.c-select-dropdown-option:visible').allTextContents())
    .map((language) => language.trim())
    .sort();
  expect(actualLanguages).toEqual(languageFormats.map(({ label }) => label).sort());
  await languageSelect.click();

  const raw = await figletText('A', '1Row');
  for (const format of languageFormats) {
    await selectOption(page, 0, format.label);
    await expectOutput(page, expectedLanguageOutput(raw, format));
  }
});

test('ascii-text-drawer: the width setting changes wrapping and keeps the exact output', async ({ page }) => {
  await page.goto('/ascii-text-drawer');
  const input = page.getByPlaceholder(tool.placeholder, { exact: true });
  await input.fill('AA AA');

  const widthInput = page.locator('.n-input-number input').first();
  await widthInput.fill('6');
  await widthInput.press('Enter');
  await expect(widthInput).toHaveValue('6');
  const narrow = await figletText('AA AA', 'Standard', 6);
  await expectOutput(page, narrow);

  await widthInput.fill('10000');
  await widthInput.press('Enter');
  await expect(widthInput).toHaveValue('10000');
  const wide = await figletText('AA AA', 'Standard', 10000);
  await expectOutput(page, wide);
  expect(wide).not.toBe(narrow);
});

test('ascii-text-drawer: unsupported Unicode input shows the translated error', async ({ page }) => {
  await page.goto('/ascii-text-drawer');
  await page.getByPlaceholder(tool.placeholder, { exact: true }).fill('\u{1F9CB}');
  await expect(page.locator('.c-alert')).toContainText(tool.error);
});
