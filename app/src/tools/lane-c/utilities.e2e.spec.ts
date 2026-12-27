import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const values = (page: Page) => page.locator('input, textarea').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));

test('case-converter: writes every case and reports a bad cleaning pattern', async ({ page }) => {
  const tool = texts('case-converter');
  await page.goto('/case-converter');
  await page.getByPlaceholder(tool['placeholder-your-string']).fill('hello World-example line');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining([
    'hello worldexample line',
    'HELLO WORLDEXAMPLE LINE',
    'helloWorldexampleLine',
    'Hello Worldexample Line',
    'HELLO_WORLDEXAMPLE_LINE',
    'hello.worldexample.line',
    'hello-worldexample-line',
    'Hello-Worldexample-Line',
    'HelloWorldexampleLine',
    'hello/worldexample/line',
    'Hello worldexample line',
    'hello_worldexample_line',
    'HeLlO WoRlDeXaMpLe lInE',
    'HELLO wORLDEXAMPLE LINE',
  ]));
  await page.getByPlaceholder(tool['placeholder-your-cleaning-regex']).fill('(');
  // The message carries the reason the browser gives.
  await expect(page.getByText(/Invalid cleaning regex: .*(Unterminated|Invalid regular expression)/)).toBeVisible();
});

test('rmb-numbers: writes amounts in financial characters', async ({ page }) => {
  await page.goto('/rmb-numbers');
  const input = page.locator('.n-input-number input');
  const shown = async () => (await page.locator('span.number, span.unit, span.cut').allInnerTexts()).join('').replace(/\s/g, '');
  for (const [amount, expected] of [['23', '贰拾叁元整'], ['1314.52', '壹仟叁佰壹拾肆元伍角贰分'], ['10500', '壹万零伍佰元整'], ['100.05', '壹佰元零伍分'], ['0', '零元整']]) {
    await input.fill(amount);
    await input.press('Enter');
    await expect.poll(shown).toBe(expected);
  }
});

test('sla-calculator: converts between availability and downtime', async ({ page }) => {
  const tool = texts('sla-calculator');
  await page.goto('/sla-calculator');
  const sla = page.locator('.n-input-number input').first();
  await sla.fill('99');
  await sla.press('Enter');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining(['14m 24s', '1h 40m 48s']));
  const duration = page.getByPlaceholder(tool['placeholder-put-downtime-duration-here']);
  await duration.fill('864s');
  // 864 seconds of a day is 1 %.
  await expect.poll(() => values(page)).toContain('99');
  await duration.fill('soon');
  await expect(page.getByText(tool['message-invalid-duration'])).toBeVisible();
});

test('random-port-generator: draws a port in range and draws again', async ({ page }) => {
  const tool = texts('random-port-generator');
  await page.goto('/random-port-generator');
  const port = page.locator('.port');
  const seen = new Set<string>();
  for (let draw = 0; draw < 5; draw++) {
    const value = (await port.innerText()).trim();
    expect(Number(value)).toBeGreaterThanOrEqual(1024);
    expect(Number(value)).toBeLessThanOrEqual(65535);
    seen.add(value);
    await page.getByRole('button', { name: tool['tag-refresh'], exact: true }).click();
  }
  expect(seen.size).toBeGreaterThan(1);
});
