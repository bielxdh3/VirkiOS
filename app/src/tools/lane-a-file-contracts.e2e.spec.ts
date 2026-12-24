import { readFile } from 'node:fs/promises';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import markdownDocx, { Packer } from 'markdown-docx';

const routeInput = (name: string, content: string, mimeType: string) => ({
  name,
  mimeType,
  buffer: Buffer.from(content, 'utf8'),
});

async function selectRadio(page: Page, group: string, option: string) {
  await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: option, exact: true }).click();
}

async function selectOption(page: Page, group: string, option: string) {
  await page.getByRole('combobox', { name: group }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function downloadResult(page: Page, testInfo: TestInfo, name: string): Promise<Buffer> {
  await expect(page.locator('[data-test="download-one"]')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-test="download-one"]').click(),
  ]);
  const path = testInfo.outputPath(name);
  await download.saveAs(path);
  return readFile(path);
}

async function openAndUpload(page: Page, route: string, file: { name: string; mimeType: string; buffer: Buffer }) {
  await page.goto(route);
  await page.locator('[data-test="file-input"]').setInputFiles(file);
  await expect(page.locator('[data-test="run"]')).toBeEnabled();
}

async function mergeTextFiles(page: Page, separator: string, testInfo: TestInfo): Promise<string> {
  await page.goto('/text-files-merge');
  await page.locator('[data-test="file-input"]').setInputFiles([
    routeInput('lane-a-first.txt', 'Lane A alpha', 'text/plain'),
    routeInput('lane-a-second.txt', 'Lane A beta\n', 'text/plain'),
  ]);
  await selectRadio(page, 'Between files', separator);
  await expect(page.locator('[data-test="run"]')).toBeEnabled();
  await page.locator('[data-test="run"]').click();
  return (await downloadResult(page, testInfo, `lane-a-merged-${separator}.txt`)).toString('utf8');
}

test.describe('Lane A native file tools: real browser content contracts', () => {
  test('text-files-merge parses the exact output for every separator option', async ({ page }, testInfo) => {
    const expected: Record<string, string> = {
      'New line': 'Lane A alpha\nLane A beta\n',
      'Blank line': 'Lane A alpha\n\nLane A beta\n',
      'File name': '=== lane-a-first.txt ===\nLane A alpha\n\n=== lane-a-second.txt ===\nLane A beta\n',
      Nothing: 'Lane A alphaLane A beta\n',
    };

    for (const separator of Object.keys(expected)) {
      expect(await mergeTextFiles(page, separator, testInfo)).toBe(expected[separator]);
    }
  });

  test('text-files-merge explains an unsupported input type and does not enable conversion', async ({ page }) => {
    await page.goto('/text-files-merge');
    await page.locator('[data-test="file-input"]').setInputFiles(routeInput('lane-a-invalid.png', 'not an image', 'image/png'));
    await expect(page.getByText('"lane-a-invalid.png" is not an accepted type here and was skipped.')).toBeVisible();
    await expect(page.locator('[data-test="run"]')).toBeDisabled();
  });

  test('vcf-to-csv parses both known contact rows and preserves the UTF-8 BOM', async ({ page }, testInfo) => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Lane A Contact',
      'N:Contact;Lane A;;;',
      'TEL;TYPE=CELL:+1 555 0100',
      'EMAIL:lane-a@example.test',
      'ORG:Lane A Lab',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Second Contact',
      'TEL:555-0101',
      'END:VCARD',
    ].join('\r\n');
    await openAndUpload(page, '/vcf-to-csv', routeInput('lane-a-contacts.vcf', vcf, 'text/vcard'));
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-contacts.csv');
    expect(Array.from(bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.subarray(3).toString('utf8')).toBe([
      'Full Name,Last Name,First Name,Phone,Email,Organization',
      '"Lane A Contact","Contact","Lane A","+1 555 0100","lane-a@example.test","Lane A Lab"',
      '"Second Contact","","","555-0101","",""',
    ].join('\n'));
  });

  test('vcf-to-csv explains a VCF with no contact', async ({ page }) => {
    await openAndUpload(page, '/vcf-to-csv', routeInput('lane-a-empty.vcf', 'Lane A has no card', 'text/vcard'));
    await page.locator('[data-test="run"]').click();
    await expect(page.getByText('this file has no contact in vCard format.')).toBeVisible();
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('docx-to-markdown parses the expected document content in both output formats', async ({ page }, testInfo) => {
    const document = await Packer.toBlob(await markdownDocx('# Lane A title\n\nLane A paragraph.'));
    const buffer = Buffer.from(await document.arrayBuffer());
    await openAndUpload(page, '/docx-to-markdown', {
      name: 'lane-a-document.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer,
    });

    await selectRadio(page, 'Output', 'Markdown');
    await page.locator('[data-test="run"]').click();
    const markdown = (await downloadResult(page, testInfo, 'lane-a-document.md')).toString('utf8');
    expect(markdown).toMatch(/^# Lane A title\s*$/m);
    expect(markdown).toContain('Lane A paragraph.');

    await page.goto('/docx-to-markdown');
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-a-document.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer,
    });
    await selectRadio(page, 'Output', 'HTML');
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    const html = (await downloadResult(page, testInfo, 'lane-a-document.html')).toString('utf8');
    expect(html).toContain('<h1>Lane A title</h1>');
    expect(html).toContain('<p>Lane A paragraph.</p>');
  });

  test('docx-to-markdown explains an invalid DOCX', async ({ page }) => {
    await openAndUpload(page, '/docx-to-markdown', routeInput(
      'lane-a-broken.docx',
      'not a Word package',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ));
    await page.locator('[data-test="run"]').click();
    await expect(page.getByText('Virki could not read this Word file.')).toBeVisible();
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  const encodings = [
    { value: 'auto', label: 'Automatic', text: 'Café', bytes: Buffer.from('Café', 'utf8') },
    { value: 'utf-8', label: 'UTF-8', text: 'Café', bytes: Buffer.from('Café', 'utf8') },
    { value: 'windows-1252', label: 'Windows-1252 (Western Europe)', text: 'Café', bytes: Buffer.from([0x43, 0x61, 0x66, 0xe9]) },
    { value: 'windows-1250', label: 'Windows-1250 (Central Europe)', text: 'Café', bytes: Buffer.from([0x43, 0x61, 0x66, 0xe9]) },
    { value: 'windows-1251', label: 'Windows-1251 (Cyrillic)', text: 'Привет', bytes: Buffer.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]) },
    { value: 'windows-1256', label: 'Windows-1256 (Arabic)', text: 'سلام', bytes: Buffer.from([0xd3, 0xe4, 0xc7, 0xe3]) },
    { value: 'iso-8859-2', label: 'ISO-8859-2', text: 'Ä', bytes: Buffer.from([0xc4]) },
    { value: 'gb18030', label: 'GB18030 (Chinese)', text: '中', bytes: Buffer.from([0xd6, 0xd0]) },
    { value: 'big5', label: 'Big5 (Chinese)', text: '中', bytes: Buffer.from([0xa4, 0xa4]) },
    { value: 'shift_jis', label: 'Shift JIS (Japanese)', text: 'あ', bytes: Buffer.from([0x82, 0xa0]) },
    { value: 'euc-kr', label: 'EUC-KR (Korean)', text: '가', bytes: Buffer.from([0xb0, 0xa1]) },
  ] as const;

  const subtitleFormats = [
    { value: 'srt', label: 'SRT', extension: 'srt' },
    { value: 'vtt', label: 'WebVTT', extension: 'vtt' },
    { value: 'ass', label: 'ASS', extension: 'ass' },
  ] as const;

  for (const encoding of encodings) {
    for (const format of subtitleFormats) {
      test(`convert-subtitles parses ${encoding.value} input as ${format.value}`, async ({ page }, testInfo) => {
        const prefix = Buffer.from('1\n00:00:01,000 --> 00:00:02,000\n', 'ascii');
        const suffix = Buffer.from('\n', 'ascii');
        const content = Buffer.concat([prefix, encoding.bytes, suffix]);
        await openAndUpload(page, '/convert-subtitles', {
          name: 'lane-a-cues.srt',
          mimeType: 'text/plain',
          buffer: content,
        });
        await selectRadio(page, 'Convert to', format.label);
        await selectOption(page, 'Text encoding', encoding.label);
        await page.locator('[data-test="run"]').click();

        const output = (await downloadResult(page, testInfo, `lane-a-${encoding.value}.${format.extension}`)).toString('utf8');
        if (format.value === 'srt') {
          expect(output).toBe(`1\n00:00:01,000 --> 00:00:02,000\n${encoding.text}\n`);
        }
        else if (format.value === 'vtt') {
          expect(output).toBe(`WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${encoding.text}\n`);
        }
        else {
          expect(output).toContain(`Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,${encoding.text}`);
        }
      });
    }
  }

  test('convert-subtitles shows a clear error for malformed subtitle content', async ({ page }) => {
    await openAndUpload(page, '/convert-subtitles', routeInput('lane-a-broken.srt', 'Lane A has no cue timing', 'text/plain'));
    await page.locator('[data-test="run"]').click();
    await expect(page.getByText('Virki found no subtitle lines in this file.')).toBeVisible();
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });
});
