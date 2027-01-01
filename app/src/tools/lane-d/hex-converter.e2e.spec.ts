import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) }).first();
const output = (page: Page, label: string) => formItem(page, label).getByTestId('area-content');

async function readOutput(page: Page, label: string) {
  return ((await output(page, label).innerText()) ?? '').replace(/\r\n/g, '\n').trim();
}

async function chooseDecodeAs(page: Page, label: string) {
  await page.locator('.c-select-input').click();
  await page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true }).click();
  await expect(page.locator('.c-select-input')).toContainText(label);
}

async function setNumber(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function setCheckbox(page: Page, name: string, checked: boolean) {
  const box = page.getByRole('checkbox', { name, exact: true });
  if ((await box.getAttribute('aria-checked')) !== String(checked)) {
    await box.click();
  }
  await expect(box).toHaveAttribute('aria-checked', String(checked));
}

async function setSwitch(page: Page, label: string, checked: boolean) {
  const control = formItem(page, label).locator('.n-switch');
  if ((await control.getAttribute('aria-checked')) !== String(checked)) {
    await control.click();
  }
  await expect(control).toHaveAttribute('aria-checked', String(checked));
}

test.describe('Tool - Hex encoder/decoder', () => {
  test('decodes and encodes every numeric format with bits, sign, endianness and float options', async ({ page }) => {
    await page.goto('/hex-converter');
    await expect(page).toHaveTitle('Hex Encoder/Decoder - Virki OS');

    const hexInput = page.getByPlaceholder('Put your Hex data here...', { exact: true });
    const numberInput = page.getByPlaceholder('Put your Numbers array here...', { exact: true });
    const decodedLabel = 'Your decoded values:';
    const encodedLabel = 'Your encoded numbers array as Hex:';

    await expect.poll(() => readOutput(page, decodedLabel)).toBe('');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('');

    await hexInput.fill('0100000002000000');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('1 2');
    await numberInput.fill('1 2');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('01 00 00 00 02 00 00 00');

    await numberInput.fill('');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('');
    await numberInput.fill(' 1 ');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('01 00 00 00');

    await chooseDecodeAs(page, 'Binary');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe(
      '00000000000000000000000000000001 00000000000000000000000000000010',
    );
    await chooseDecodeAs(page, 'Hexadecimal');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('00000001 00000002');
    await chooseDecodeAs(page, 'Char/ASCII');
    await hexInput.fill('4100000042000000');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('A B');
    await chooseDecodeAs(page, 'Decimal');

    await setNumber(page, 'Bits:', '16');
    await hexInput.fill('0102');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('513');
    await numberInput.fill('258');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('02 01');
    await setCheckbox(page, 'Big Endian', true);
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('258');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('01 02');
    await setCheckbox(page, 'Big Endian', false);
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('513');

    await setNumber(page, 'Bits:', '8');
    await setCheckbox(page, 'Signed', true);
    await hexInput.fill('ff');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('-1');
    await numberInput.fill('-1');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('ff');

    await setCheckbox(page, 'Signed', false);
    await setCheckbox(page, 'Floating Point', true);
    await setNumber(page, 'Bits:', '32');
    await hexInput.fill('0000c03f');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('1.5');
    await numberInput.fill('1.5');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('00 00 c0 3f');
    await setCheckbox(page, 'Big Endian', true);
    await hexInput.fill('3fc00000');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('1.5');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('3f c0 00 00');

    await setSwitch(page, 'Uppercase', true);
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('3F C0 00 00');

    await hexInput.fill('zz');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('Error: Invalid hexadecimal input.');
    await numberInput.fill('1 nope 3');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe("Error: Invalid number 'nope' at index 1");
  });

  test('decodes and encodes UTF-8 text and applies grouping and row splitting', async ({ page }) => {
    await page.goto('/hex-converter');
    await chooseDecodeAs(page, 'UTF8 string');

    const hexInput = page.getByPlaceholder('Put your Hex data here...', { exact: true });
    const textInput = page.getByPlaceholder('Put your text here...', { exact: true });
    const decodedLabel = 'Your decoded values:';
    const utf8Label = 'Your encoded string as UTF8 Hex:';

    await expect(page.locator('.n-form-item').filter({ hasText: 'Your encoded numbers array as Hex:' })).toHaveCount(0);
    await hexInput.fill('48656c6c6f');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('Hello');
    await expect.poll(() => readOutput(page, utf8Label)).toBe('');

    await textInput.fill('Olá, 世界');
    await expect.poll(() => readOutput(page, utf8Label)).toBe('4f 6c c3 a1 2c 20 e4 b8 96 e7 95 8c');

    await setSwitch(page, 'Uppercase', true);
    await expect.poll(() => readOutput(page, utf8Label)).toBe('4F 6C C3 A1 2C 20 E4 B8 96 E7 95 8C');
    await setSwitch(page, 'Uppercase', false);

    await textInput.fill('ABCDEFGH');
    await setNumber(page, 'Group by', '2');
    await expect.poll(() => readOutput(page, utf8Label)).toBe('4142 4344 4546 4748');
    await setNumber(page, 'Split as rows by', '2');
    await expect.poll(() => readOutput(page, utf8Label)).toBe('4142 4344\n4546 4748');
    await setNumber(page, 'Group by', '0');
    await expect.poll(() => readOutput(page, utf8Label)).toBe('4142434445464748');

    await hexInput.fill('not hex');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('Error: Invalid hexadecimal input.');
  });

  test('decodes and encodes C-style structs, all type families and fallback types', async ({ page }) => {
    await page.goto('/hex-converter');
    await page.locator('.n-radio').filter({ hasText: 'C/C++ typed struct' }).click();

    const structInput = page.getByPlaceholder('Put your Struct defintion here...', { exact: true });
    const hexInput = page.getByPlaceholder('Put your Hex data here...', { exact: true });
    const jsonInput = page.getByPlaceholder('Put your Struct to encode here...', { exact: true });
    const decodedLabel = 'Your decoded values:';
    const encodedLabel = 'Your encoded struct as Hex:';

    await expect.poll(() => readOutput(page, decodedLabel)).toBe('');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('');

    await hexInput.fill('0100000002000000');
    await expect.poll(async () => JSON.parse(await readOutput(page, decodedLabel))).toEqual({ x: 1, y: 2 });
    await jsonInput.fill('{"x": 42, "y": -7}');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('2a 00 00 00 f9 ff ff ff');

    await structInput.fill(`{
      label: "char[3]",
      count: "uint16be",
      ratio: "floatbe",
      hexValue: "0xuint8",
      binaryValue: "0buint8",
      values: "int16[2]",
      nested: { signed: "int8" }
    }`);
    await hexInput.fill('41424301023fc000000f0501000200fe');
    await expect.poll(async () => JSON.parse(await readOutput(page, decodedLabel))).toEqual({
      label: 'ABC',
      count: 258,
      ratio: 1.5,
      hexValue: '0f',
      binaryValue: '00000101',
      values: [1, 2],
      nested: { signed: -2 },
    });

    await jsonInput.fill(`{
      label: "XYZ",
      count: 258,
      ratio: 1.5,
      hexValue: 15,
      binaryValue: 5,
      values: [1, 2],
      nested: { signed: -2 }
    }`);
    await expect.poll(() => readOutput(page, encodedLabel)).toBe(
      '58 59 5a 01 02 3f c0 00 00 0f 05 01 00 02 00 fe',
    );
    await setSwitch(page, 'Uppercase', true);
    await expect.poll(() => readOutput(page, encodedLabel)).toBe(
      '58 59 5A 01 02 3F C0 00 00 0F 05 01 00 02 00 FE',
    );

    await structInput.fill('{ x: }');
    await expect(page.locator('.feedback')).toHaveText('Struct definition is not a valid JSON');
    await expect.poll(() => readOutput(page, decodedLabel)).toContain('Error:');

    await structInput.fill('{ x: "nope" }');
    await expect(page.locator('.feedback')).toHaveCount(0);
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('Error: Unsupported type: nope');
    await expect.poll(() => readOutput(page, encodedLabel)).toBe('Error: Unsupported type: nope');

    await structInput.fill('{ x: "uint8[]" }');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('Error: Unsupported unsized array: uint8[]');

    await structInput.fill('{ x: "uint8" }');
    await hexInput.fill('zz');
    await expect.poll(() => readOutput(page, decodedLabel)).toBe('Error: Invalid hexadecimal input.');
  });
});