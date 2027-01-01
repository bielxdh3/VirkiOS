import { expect, test, type Locator, type Page } from '@playwright/test';

async function chooseOption(page: Page, select: Locator, optionName: string) {
  await select.click();
  const menu = page.locator('.n-select-menu:visible').last();
  const option = menu.getByText(optionName, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(menu).toBeHidden();
  await expect(select).toContainText(optionName);
}

async function chooseCustomOption(page: Page, selectIndex: number, optionName: string) {
  await page.locator('.c-select-input').nth(selectIndex).click();
  const option = page.locator('.c-select-dropdown-option:visible').filter({ hasText: optionName });
  await expect(option).toHaveCount(1);
  await option.click();
}

async function assertBinaryResult(
  page: Page,
  expected: { signed: string; unsigned: string; binary: string; hexadecimal: string; octal: string },
) {
  await expect(page.getByRole('textbox', { name: 'Decimal (Signed):', exact: true })).toHaveValue(expected.signed);
  await expect(page.getByRole('textbox', { name: 'Decimal (Unigned):', exact: true })).toHaveValue(expected.unsigned);
  await expect(page.getByRole('textbox', { name: 'Binary:', exact: true })).toHaveValue(`0b${expected.binary}`);
  await expect(page.getByRole('textbox', { name: 'Hexadecimal:', exact: true })).toHaveValue(expected.hexadecimal);
  await expect(page.getByRole('textbox', { name: 'Octal:', exact: true })).toHaveValue(expected.octal);
  await expect(page.locator('.n-tag')).toHaveText(expected.binary.split(''));
}

test.describe('Tool - Arithmetic sequence', () => {
  test('uses the selected first term, difference, term count, and separator', async ({ page }) => {
    await page.goto('/arithmetic-sequence');
    await page.getByRole('spinbutton', { name: 'First term (a₁)', exact: true }).fill('3');
    await page.getByRole('spinbutton', { name: 'Common difference (d)', exact: true }).fill('4');
    await page.getByRole('spinbutton', { name: 'How many terms (1 to 1000)', exact: true }).fill('4');
    await page.getByRole('textbox', { name: 'Separator between terms', exact: true }).fill('\\n');
    await page.getByRole('button', { name: 'Generate sequence', exact: true }).click();

    await expect(page.getByRole('textbox', { name: 'Generated sequence', exact: true })).toHaveValue('3\n7\n11\n15');
  });
});

test.describe('Tool - Binary calculator', () => {
  const cases = [
    {
      operation: 'A AND B',
      aFormat: 'Decimal', a: '5',
      bFormat: 'Hexadecimal:', b: '0x3',
      result: {
        signed: '1', unsigned: '1',
        binary: '00000000000000000000000000000001',
        hexadecimal: '0x1', octal: '0o1',
      },
    },
    {
      operation: 'A OR B',
      aFormat: 'Hexadecimal:', a: '0x5',
      bFormat: 'Hexadecimal:', b: '0x3',
      result: {
        signed: '7', unsigned: '7',
        binary: '00000000000000000000000000000111',
        hexadecimal: '0x7', octal: '0o7',
      },
    },
    {
      operation: 'A XOR B',
      aFormat: 'Octal:', a: '0o5',
      bFormat: 'Octal:', b: '0o3',
      result: {
        signed: '6', unsigned: '6',
        binary: '00000000000000000000000000000110',
        hexadecimal: '0x6', octal: '0o6',
      },
    },
    {
      operation: 'A << B (Left Shift)',
      aFormat: 'Binary:', a: '0b101',
      bFormat: 'Binary:', b: '1',
      result: {
        signed: '10', unsigned: '10',
        binary: '00000000000000000000000000001010',
        hexadecimal: '0xA', octal: '0o12',
      },
    },
    {
      operation: 'A >> B (Right Shift)',
      aFormat: 'Decimal', a: '5',
      bFormat: 'Decimal', b: '1',
      result: {
        signed: '2', unsigned: '2',
        binary: '00000000000000000000000000000010',
        hexadecimal: '0x2', octal: '0o2',
      },
    },
    {
      operation: 'NOT A',
      aFormat: 'Decimal', a: '-1',
      bFormat: 'Decimal', b: '',
      result: {
        signed: '0', unsigned: '0',
        binary: '00000000000000000000000000000000',
        hexadecimal: '0x0', octal: '0o0',
      },
    },
  ] as const;

  for (const testCase of cases) {
    test(`${testCase.operation} parses both selected input bases and shows every result format`, async ({ page }) => {
      await page.goto('/binary-calculator');
      const inputFormats = page.locator('.n-base-selection');
      await chooseOption(page, inputFormats.nth(0), testCase.aFormat);
      await chooseOption(page, inputFormats.nth(1), testCase.bFormat);
      await page.getByRole('textbox', { name: 'A=', exact: true }).fill(testCase.a);
      await page.getByRole('textbox', { name: 'B=', exact: true }).fill(testCase.b);
      await chooseCustomOption(page, 0, testCase.operation);

      await assertBinaryResult(page, testCase.result);
    });
  }

  test('shows a clear error for invalid decimal input', async ({ page }) => {
    await page.goto('/binary-calculator');
    await page.getByRole('textbox', { name: 'A=', exact: true }).fill('not a number');

    await expect(page.getByText('Number is invalid', { exact: true })).toHaveCount(2);
    await expect(page.getByRole('textbox', { name: 'Decimal (Signed):', exact: true })).toHaveCount(0);
  });
});

test.describe('Tool - Fraction decimal converter', () => {
  test('shows fraction, inch, and millimeter values for both modes and every option', async ({ page }) => {
    await page.goto('/fraction-decimal-converter');
    const fractionInput = page.locator('.n-form-item').filter({ hasText: 'Fraction:' }).locator('.n-input input');
    const decimalPlaces = page
      .locator('.n-form-item')
      .filter({ hasText: 'Decimal Places:' })
      .locator('.n-input-number input');
    const decimalValue = page
      .locator('.n-form-item')
      .filter({ hasText: 'Decimal Value:' })
      .locator('.n-input-number input');
    await fractionInput.fill('3/16');
    for (const [places, inches, millimeters] of [
      [0, '0', '5'],
      [1, '0.2', '4.8'],
      [2, '0.19', '4.76'],
      [3, '0.188', '4.762'],
      [4, '0.1875', '4.7625'],
      [5, '0.18750', '4.76250'],
      [6, '0.187500', '4.762500'],
      [7, '0.1875000', '4.7625000'],
      [8, '0.18750000', '4.76250000'],
    ] as const) {
      await decimalPlaces.fill(String(places));
      await expect(page.getByRole('textbox', { name: 'Decimal Inches:', exact: true })).toHaveValue(inches);
      await expect(page.getByRole('textbox', { name: 'Millimeters:', exact: true })).toHaveValue(millimeters);
    }

    const selects = page.locator('.n-base-selection');
    await chooseOption(page, selects.nth(0), 'Decimal → Fraction');
    await decimalPlaces.fill('4');
    await decimalValue.fill('0.3');

    for (const [denominator, expectedFraction] of [
      [16, '5/16'],
      [32, '5/16'],
      [64, '19/64'],
      [128, '19/64'],
    ] as const) {
      await chooseOption(page, selects.nth(2), `1/${denominator}`);
      await expect(page.getByRole('textbox', { name: 'Fraction:', exact: true })).toHaveValue(expectedFraction);
      await expect(page.getByRole('textbox', { name: 'Decimal Inches:', exact: true })).toHaveValue('0.3000');
      await expect(page.getByRole('textbox', { name: 'Millimeters:', exact: true })).toHaveValue('7.6200');
    }

    await chooseOption(page, selects.nth(1), 'Millimeters:');
    await decimalValue.fill('25.4');
    await expect(page.getByRole('textbox', { name: 'Fraction:', exact: true })).toHaveValue('1');
    await expect(page.getByRole('textbox', { name: 'Decimal Inches:', exact: true })).toHaveValue('1.0000');
    await expect(page.getByRole('textbox', { name: 'Millimeters:', exact: true })).toHaveValue('25.4000');
  });
});

test.describe('Tool - Math evaluator', () => {
  test('shows the evaluated expression result', async ({ page }) => {
    await page.goto('/math-evaluator');
    await page.getByPlaceholder('Your math expression (ex: 2*sqrt(6) )...', { exact: true }).fill('2 * sqrt(49) + 1');

    await expect(page.locator('.c-card').last()).toContainText('15');
  });
});

test.describe('Tool - Math formats converter', () => {
  // One test per case: each reloads the page, so a single loop does not fit one test's time budget.
  const cases = [
    { source: 'AsciiMath', target: 'Latex', input: 'x^2', expected: 'x^{2}' },
    { source: 'Latex', target: 'Latex', input: 'x', expected: 'x' },
    { source: 'MathML', target: 'MathML', input: '<math><mi>x</mi></math>', expected: '<math><mi>x</mi></math>' },
    { source: 'Html', target: 'Html', input: '<span>x</span>', expected: '<span>x</span>' },
    {
      source: 'OOML',
      target: 'OOML',
      input: '<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>',
      expected: '<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>',
    },
    { source: 'Latex', target: 'AsciiMath', input: '\\frac{1}{2}', expected: 'frac(1)(2)' },
    { source: 'Latex', target: 'Typst', input: 'x', expected: 'x' },
  ];

  for (const testCase of cases) {
    test(`converts ${testCase.source} to ${testCase.target}`, async ({ page }) => {
      await page.goto('/math-formats-converter');
      await page.getByRole('textbox', { name: 'Mathematical expression to convert', exact: true }).fill(testCase.input);
      await chooseCustomOption(page, 0, testCase.source);
      await chooseCustomOption(page, 1, testCase.target);

      await expect(page.locator('[data-test-id="area-content"]')).toHaveText(testCase.expected, { useInnerText: true });
    });
  }
});

test.describe('Tool - Number to words', () => {
  test('uses the uppercase and conjunction options for each input line', async ({ page }) => {
    await page.goto('/number-to-words');
    const input = page.getByRole('textbox', {
      name: 'One number per line, no thousands separators (1500, not 1,500)',
      exact: true,
    });
    const output = page.getByRole('textbox', { name: 'In words', exact: true });
    await input.fill('123\n7');
    await page.locator('[data-test="run"]').click();
    await expect(output).toHaveValue('One Hundred And Twenty Three\nSeven');

    await page.getByRole('switch', { name: 'Use "and" between the parts', exact: true }).click();
    await page.locator('[data-test="run"]').click();
    await expect(output).toHaveValue('One Hundred Twenty Three\nSeven');

    await page.getByRole('switch', { name: 'All uppercase', exact: true }).click();
    await page.getByRole('switch', { name: 'Use "and" between the parts', exact: true }).click();
    await page.locator('[data-test="run"]').click();
    await expect(output).toHaveValue('ONE HUNDRED AND TWENTY THREE\nSEVEN');
  });
});

test.describe('Tool - Sum numbers', () => {
  test('uses automatic and separator extraction and the running sum option', async ({ page }) => {
    await page.goto('/sum-numbers');
    const input = page.getByRole('textbox', { name: 'Text or list with numbers', exact: true });
    const output = page.getByRole('textbox', { name: 'Sum', exact: true });

    await page.getByRole('radio', { name: 'Automatically', exact: true }).click();
    await input.fill('The 2 cats have 4 and 7 kittens');
    await page.locator('[data-test="run"]').click();
    await expect(output).toHaveValue('13');

    await page.getByRole('radio', { name: 'By separator', exact: true }).click();
    await page.getByRole('textbox', { name: 'Separator', exact: true }).fill(';');
    await input.fill('2;4;7');
    await page.locator('[data-test="run"]').click();
    await expect(output).toHaveValue('13');

    await page.getByRole('switch', { name: 'Show the running sum', exact: true }).click();
    await page.locator('[data-test="run"]').click();
    await expect(output).toHaveValue('2\n6\n13\n');
  });
});

test.describe('Tool - Tip calculator', () => {
  test('shows all quick tip amounts and splits the total across five people', async ({ page }) => {
    await page.goto('/tip-calculator');
    const billAmount = page
      .locator('.n-form-item')
      .filter({ hasText: 'Bill Amount:' })
      .locator('.n-input-number input');
    const people = page
      .locator('.n-form-item')
      .filter({ hasText: 'Number of person:' })
      .locator('.n-input-number input');
    await billAmount.fill('100');
    await people.fill('5');

    for (const [percentage, tip, total, each] of [
      [10, '10', '110', '22'],
      [15, '15', '115', '23'],
      [18, '18', '118', '23.6'],
      [20, '20', '120', '24'],
      [25, '25', '125', '25'],
    ] as const) {
      await page.getByRole('button', { name: `${percentage}%`, exact: true }).click();
      await expect(page.getByRole('textbox', { name: 'Tip Amount:', exact: true })).toHaveValue(tip);
      await expect(page.getByRole('textbox', { name: 'Total Bill:', exact: true })).toHaveValue(total);
      await expect(page.getByRole('textbox', { name: 'Amount Per Person:', exact: true })).toHaveValue(each);
    }
  });
});

test.describe('Tool - Trigonometric/equation curve visualizer', () => {
  test('shows the positive and negative extrema of sine across a full cycle', async ({ page }) => {
    await page.goto('/trigo-viewer');
    await page.getByRole('textbox', { name: 'Equation in term of x:', exact: true }).fill('sin(x)');
    const domain = page.locator('.n-input-number input');
    await domain.nth(0).fill('0');
    await domain.nth(0).blur();
    await domain.nth(1).fill('360');
    await domain.nth(1).blur();
    await page.getByRole('button', { name: 'Reset Zoom', exact: true }).click();

    const canvas = page.locator('canvas');
    const extremaPixels = async () => canvas.evaluate((element) => {
      const canvasElement = element as HTMLCanvasElement;
      const context = canvasElement.getContext('2d');
      if (!context) {
        return { positivePeak: 0, negativeTrough: 0 };
      }

      const { width, height } = canvasElement;
      const pixels = context.getImageData(0, 0, width, height).data;
      let positivePeak = 0;
      let negativeTrough = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const offset = (y * width + x) * 4;
          const red = pixels[offset];
          const green = pixels[offset + 1];
          const blue = pixels[offset + 2];
          if (red < 110 && green > 130 && blue > 100 && green > red * 1.6 && green > blue * 1.1) {
            if (x > width * 0.15 && x < width * 0.35 && y < height * 0.4) {
              positivePeak++;
            }
            if (x > width * 0.65 && x < width * 0.85 && y > height * 0.6) {
              negativeTrough++;
            }
          }
        }
      }
      return { positivePeak, negativeTrough };
    });

    await expect.poll(async () => (await extremaPixels()).positivePeak).toBeGreaterThan(5);
    await expect.poll(async () => (await extremaPixels()).negativeTrough).toBeGreaterThan(5);
  });

  test('plots a linear equation through the expected quadrants', async ({ page }) => {
    await page.goto('/trigo-viewer');
    await page.getByRole('textbox', { name: 'Equation in term of x:', exact: true }).fill('x/180');
    const canvas = page.locator('canvas');
    const quadrantPixels = async () =>
      canvas.evaluate((element) => {
        const canvasElement = element as HTMLCanvasElement;
        const context = canvasElement.getContext('2d');
        if (!context) {
          return { bottomLeft: 0, topRight: 0 };
        }
        const { width, height } = canvasElement;
        const pixels = context.getImageData(0, 0, width, height).data;
        let bottomLeft = 0;
        let topRight = 0;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const offset = (y * width + x) * 4;
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];
            if (red < 110 && green > 130 && blue > 100 && green > red * 1.6 && green > blue * 1.1) {
              if (x < width * 0.25 && y > height * 0.65) {
                bottomLeft++;
              }
              if (x > width * 0.75 && y < height * 0.35) {
                topRight++;
              }
            }
          }
        }
        return { bottomLeft, topRight };
      });

    await expect.poll(async () => (await quadrantPixels()).bottomLeft).toBeGreaterThan(2);
    await expect.poll(async () => (await quadrantPixels()).topRight).toBeGreaterThan(2);
  });

  test('shows clear equation and domain errors and removes the stale curve', async ({ page }) => {
    await page.goto('/trigo-viewer');
    const equation = page.getByRole('textbox', { name: 'Equation in term of x:', exact: true });
    const domain = page.locator('.n-input-number input');
    const greenPixels = async () =>
      page.locator('canvas').evaluate((element) => {
        const canvasElement = element as HTMLCanvasElement;
        const context = canvasElement.getContext('2d');
        if (!context) {
          return 0;
        }
        const { width, height } = canvasElement;
        const pixels = context.getImageData(0, 0, width, height).data;
        let count = 0;
        for (let y = 0; y < height; y++) {
          if (y < height * 0.2 || y > height * 0.8) {
            continue;
          }
          for (let x = 0; x < width; x++) {
            const offset = (y * width + x) * 4;
            const red = pixels[offset];
            const green = pixels[offset + 1];
            const blue = pixels[offset + 2];
            if (red < 110 && green > 130 && blue > 100 && green > red * 1.6 && green > blue * 1.1) {
              count++;
            }
          }
        }
        return count;
      });

    await expect.poll(greenPixels).toBeGreaterThan(5);
    await equation.fill('sin(');
    await expect(page.getByRole('alert')).toHaveText(
      'Enter a valid equation in terms of x that produces real values.',
    );
    await expect.poll(greenPixels).toBe(0);

    await equation.fill('');
    await expect(page.getByRole('alert')).toHaveText(
      'Enter a valid equation in terms of x that produces real values.',
    );
    await expect.poll(greenPixels).toBe(0);

    await equation.fill('x/180');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect.poll(greenPixels).toBeGreaterThan(5);

    await domain.nth(0).fill('180');
    await domain.nth(0).blur();
    await expect(page.getByRole('alert')).toHaveText('Enter a valid domain with the minimum less than the maximum.');
    await expect.poll(greenPixels).toBe(0);

    await domain.nth(1).fill('-180');
    await domain.nth(1).blur();
    await expect(page.getByRole('alert')).toHaveText('Enter a valid domain with the minimum less than the maximum.');
    await expect.poll(greenPixels).toBe(0);

    await domain.nth(0).fill('-180');
    await domain.nth(0).blur();
    await domain.nth(1).fill('180');
    await domain.nth(1).blur();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect.poll(greenPixels).toBeGreaterThan(5);
  });
});
