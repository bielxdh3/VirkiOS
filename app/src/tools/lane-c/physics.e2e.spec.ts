import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

const field = (page: Page, label: string) => page.getByLabel(label.trim(), { exact: true });

async function setNumberField(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.blur();
}

async function chooseNSelect(select: Locator, option: string) {
  const page = select.page();
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  if ((await entry.count()) === 0) {
    const list = menu.locator('.v-vl');
    if ((await list.count()) > 0) {
      await list.evaluate((element) => {
        (element as HTMLElement).scrollTop = 0;
      });
      await page.waitForTimeout(100);
      for (;;) {
        if ((await entry.count()) > 0) {
          break;
        }
        const moved = await list.evaluate((element) => {
          const target = element as HTMLElement;
          const before = target.scrollTop;
          target.scrollTop += Math.max(target.clientHeight, 40);
          return target.scrollTop !== before;
        });
        if (!moved) {
          break;
        }
        await page.waitForTimeout(50);
      }
    }
  }
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
}

test.describe('Physics - fitness-computer', () => {
  const tool = texts('fitness-computer');
  const formula = (page: Page) => formItem(page, tool['label-formula']).locator('.n-select');
  const activity = (page: Page) => formItem(page, tool['label-activity-level']).locator('.n-select');

  async function chooseFormula(page: Page, label: string) {
    await chooseNSelect(formula(page), label);
    await expect(formula(page)).toContainText(label);
  }

  async function chooseActivity(page: Page, label: string) {
    await chooseNSelect(activity(page), label);
    await expect(activity(page)).toContainText(label);
  }

  async function chooseRadio(page: Page, label: string) {
    const radio = page.locator('.n-radio').filter({ has: page.getByText(label, { exact: true }) });
    await expect(radio).toHaveCount(1);
    await radio.click();
  }

  test('computes BMR and every TDEE activity level for both genders', async ({ page }) => {
    await page.goto('/fitness-computer');
    await expect(field(page, tool['label-bmr-kcal-day'])).toHaveValue('1730');

    await chooseFormula(page, tool['label-tdee-calories']);
    await expect(field(page, tool['label-tdee-calories-kcal-day'])).toHaveValue('2682');
    for (const [optionKey, expected] of [
      ['label-sedentary-little-or-no-exercise', '2076'],
      ['label-light-exercise-1-3-times-week', '2379'],
      ['label-moderate-exercise-4-5-times-week', '2682'],
      ['label-active-daily-exercise-or-intense-exercise-3-4-times-week', '2984'],
      ['label-very-active-intense-exercise-6-7-times-week', '3287'],
      ['label-extra-active-very-intense-exercise-daily-or-physical-job', '3633'],
    ]) {
      await chooseActivity(page, tool[optionKey]);
      await expect(field(page, tool['label-tdee-calories-kcal-day'])).toHaveValue(expected);
    }

    await chooseRadio(page, tool['tag-female']);
    await expect(field(page, tool['label-tdee-calories-kcal-day'])).toHaveValue('3284');
    await chooseActivity(page, tool['label-moderate-exercise-4-5-times-week']);
    await expect(field(page, tool['label-tdee-calories-kcal-day'])).toHaveValue('2424');
    await chooseFormula(page, tool['label-bmr']);
    await expect(field(page, tool['label-bmr-kcal-day'])).toHaveValue('1564');
  });

  test('computes every formula, category, measurement method and heart-rate zone', async ({ page }) => {
    await page.goto('/fitness-computer');

    await chooseFormula(page, tool['label-bmi']);
    for (const [weight, bmi, category] of [
      ['40', '12.30', 'Severe underweight'],
      ['52', '16.00', 'Moderate underweight'],
      ['60', '18.50', 'Normal'],
      ['75', '23.10', 'Normal'],
      ['95', '29.30', 'Overweight'],
      ['110', '34.00', 'Obese class I'],
      ['125', '38.60', 'Obese class II'],
      ['150', '46.30', 'Obese class III'],
    ]) {
      await setNumberField(page, 'Weight (kg):', weight);
      await expect(field(page, tool['label-bmi'])).toHaveValue(bmi);
      await expect(field(page, tool['label-bmi-category'])).toHaveValue(category);
      await expect(field(page, tool['label-healthy-range-min'])).toHaveValue('59.9');
      await expect(field(page, tool['label-healthy-range-max'])).toHaveValue('80.7');
    }
    await setNumberField(page, 'Weight (kg):', '75');

    await chooseFormula(page, tool['label-ideal-weight']);
    for (const [optionKey, expected] of [
      ['label-ideal-weight', '74.1'],
      ['label-devine-1974', '75.0'],
      ['label-hamwi-1964', '77.3'],
      ['label-miller-1983', '71.5'],
      ['label-robinson-1983', '72.6'],
    ]) {
      await expect(field(page, tool[optionKey])).toHaveValue(expected);
    }
    await chooseRadio(page, tool['tag-female']);
    for (const [optionKey, expected] of [
      ['label-ideal-weight', '68.8'],
      ['label-devine-1974', '70.5'],
      ['label-hamwi-1964', '69.4'],
      ['label-miller-1983', '67.9'],
      ['label-robinson-1983', '67.5'],
    ]) {
      await expect(field(page, tool[optionKey])).toHaveValue(expected);
    }
    await chooseRadio(page, tool['tag-male']);

    await chooseFormula(page, tool['label-body-fat-us-navy']);
    await expect(field(page, tool['label-body-fat'])).toHaveValue('10.3');
    await expect(field(page, tool['label-fat-mass'])).toHaveValue('7.7');
    await expect(field(page, tool['label-lean-mass'])).toHaveValue('67.3');
    await chooseRadio(page, tool['tag-female']);
    await expect(field(page, tool['label-body-fat'])).toHaveValue('22.1');
    await expect(field(page, tool['label-fat-mass'])).toHaveValue('16.6');
    await expect(field(page, tool['label-lean-mass'])).toHaveValue('58.4');

    await setNumberField(page, 'Hip (cm):', '0');
    await expect(page.getByRole('alert')).toHaveText(
      'Neck, waist and hip (for women) must be positive, and the waist must be larger than the neck.',
    );
    await expect(field(page, tool['label-body-fat'])).toHaveCount(0);
    await setNumberField(page, 'Hip (cm):', '95');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(field(page, tool['label-body-fat'])).toHaveValue('22.1');

    await chooseFormula(page, tool['label-body-fat-bmi']);
    await expect(field(page, tool['label-body-fat'])).toHaveValue('29.3');
    await expect(field(page, tool['label-fat-mass'])).toHaveValue('22.0');
    await expect(field(page, tool['label-lean-mass'])).toHaveValue('53.0');
    await chooseRadio(page, tool['tag-male']);
    await expect(field(page, tool['label-body-fat'])).toHaveValue('18.5');
    await expect(field(page, tool['label-fat-mass'])).toHaveValue('13.9');
    await expect(field(page, tool['label-lean-mass'])).toHaveValue('61.1');

    await chooseFormula(page, tool['label-max-heart-rate']);
    await expect(field(page, tool['label-max-heart-rate-bpm'])).toHaveValue('187');
    for (const [zone, expected] of [
      ['Zone 1 - Recovery', '94 - 112: Very light activity, warm-up and recovery'],
      ['Zone 2 - Endurance', '112 - 131: Light aerobic, fat burning, base fitness'],
      ['Zone 3 - Aerobic', '131 - 150: Moderate aerobic, cardiovascular improvement'],
      ['Zone 4 - Threshold', '150 - 168: Hard effort, lactate threshold training'],
      ['Zone 5 - Maximum', '168 - 187: Maximum effort, anaerobic capacity'],
    ]) {
      await expect(field(page, zone)).toHaveValue(expected);
    }
    await setNumberField(page, tool['label-age'], '45');
    await expect(field(page, tool['label-max-heart-rate-bpm'])).toHaveValue('177');
    await expect(field(page, 'Zone 5 - Maximum')).toHaveValue('159 - 177: Maximum effort, anaerobic capacity');

    await setNumberField(page, tool['label-age'], '');
    await expect(page.getByRole('alert')).toHaveText('Enter valid numbers for every required field.');
    await expect(field(page, tool['label-max-heart-rate-bpm'])).toHaveCount(0);
    await setNumberField(page, tool['label-age'], '30');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(field(page, tool['label-max-heart-rate-bpm'])).toHaveValue('187');
  });

  test('converts every formula result to US units', async ({ page }) => {
    await page.goto('/fitness-computer');
    await chooseRadio(page, tool['tag-us-lbs-inches']);
    await expect(formItem(page, 'Height (in):').locator('input')).toHaveValue('70.87');
    await expect(formItem(page, 'Weight (lbs):').locator('input')).toHaveValue('165.35');

    await expect(field(page, tool['label-bmr-kcal-day'])).toHaveValue('1730');

    await chooseFormula(page, tool['label-bmi']);
    await expect(field(page, tool['label-bmi'])).toHaveValue('23.10');
    await expect(field(page, tool['label-bmi-category'])).toHaveValue('Normal');
    await expect(field(page, tool['label-healthy-range-min'])).toHaveValue('59.9');
    await expect(field(page, tool['label-healthy-range-max'])).toHaveValue('80.7');

    await chooseFormula(page, tool['label-ideal-weight']);
    for (const [optionKey, expected] of [
      ['label-ideal-weight', '163.4'],
      ['label-devine-1974', '165.3'],
      ['label-hamwi-1964', '170.4'],
      ['label-miller-1983', '157.6'],
      ['label-robinson-1983', '160.3'],
    ]) {
      await expect(field(page, tool[optionKey])).toHaveValue(expected);
    }

    await chooseFormula(page, tool['label-body-fat-us-navy']);
    await expect(field(page, tool['label-body-fat'])).toHaveValue('10.3');
    await expect(field(page, tool['label-fat-mass'])).toHaveValue('17.0');
    await expect(field(page, tool['label-lean-mass'])).toHaveValue('148.4');

    await chooseFormula(page, tool['label-body-fat-bmi']);
    await expect(field(page, tool['label-body-fat'])).toHaveValue('18.5');
    await expect(field(page, tool['label-fat-mass'])).toHaveValue('30.6');
    await expect(field(page, tool['label-lean-mass'])).toHaveValue('134.7');

    await setNumberField(page, 'Weight (lbs):', '0');
    await expect(page.getByRole('alert')).toHaveText('Height and weight must be greater than zero.');
    await expect(field(page, tool['label-body-fat'])).toHaveCount(0);
    await setNumberField(page, 'Weight (lbs):', '165.35');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(field(page, tool['label-body-fat'])).toHaveValue('18.5');
  });
});

test.describe('Physics - illuminance-converter', () => {
  const tool = texts('illuminance-converter');

  async function unitInput(page: Page, label: string) {
    const group = page.locator('.n-input-group').filter({
      has: page.locator('.n-input-group-label').getByText(label, { exact: true }),
    });
    await expect(group).toHaveCount(1);
    return group.locator('.n-input-number input');
  }

  async function expectUnitValue(page: Page, label: string, expected: number) {
    const input = await unitInput(page, label);
    await expect
      .poll(async () => {
        const value = (await input.inputValue()).replaceAll(',', '');
        return value !== '' && Math.abs(Number(value) - expected) <= 1e-6;
      })
      .toBe(true);
  }

  test('converts every unit from every other unit', async ({ page }) => {
    await page.goto('/illuminance-converter');
    for (const [label, expected] of [
      ['Lux', 20000],
      ['Foot-Candles', 1858.0608],
      ['Nox', 20000000],
      ['Phot', 2],
      ['Flame', 464.5152],
    ] as const) {
      await expectUnitValue(page, label, expected);
    }

    for (const [sourceLabel, sourceValue, expected] of [
      [
        'Lux',
        '1000',
        { 'Lux': 1000, 'Foot-Candles': 92.90304, 'Nox': 1000000, 'Phot': 0.1, 'Flame': 23.22576 },
      ],
      [
        'Foot-Candles',
        '10',
        { 'Lux': 107.639104, 'Foot-Candles': 10, 'Nox': 107639.104167, 'Phot': 0.010763, 'Flame': 2.499999 },
      ],
      [
        'Nox',
        '1000000',
        { 'Lux': 1000, 'Foot-Candles': 92.90304, 'Nox': 1000000, 'Phot': 0.1, 'Flame': 23.22576 },
      ],
      [
        'Phot',
        '1',
        { 'Lux': 10000, 'Foot-Candles': 929.0304, 'Nox': 10000000, 'Phot': 1, 'Flame': 232.2576 },
      ],
      [
        'Flame',
        '10',
        { 'Lux': 430.556416, 'Foot-Candles': 39.999999, 'Nox': 430556.416668, 'Phot': 0.043055, 'Flame': 10 },
      ],
    ] as const) {
      await (await unitInput(page, sourceLabel)).fill(sourceValue);
      for (const [label, value] of Object.entries(expected)) {
        await expectUnitValue(page, label, value);
      }
    }
  });

  test('reports empty and negative values and recovers when a valid number is entered', async ({ page }) => {
    await page.goto('/illuminance-converter');
    const lux = await unitInput(page, 'Lux');

    await lux.fill('');
    await expect(page.getByRole('alert')).toHaveText(tool['message-invalid-number']);
    for (const label of ['Lux', 'Foot-Candles', 'Nox', 'Phot', 'Flame']) {
      await expect(await unitInput(page, label)).toHaveValue('');
    }

    await lux.fill('-5');
    await expect(page.getByRole('alert')).toHaveText(tool['message-invalid-number']);
    await expect(lux).toHaveValue('');

    await lux.fill('1000');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expectUnitValue(page, 'Lux', 1000);
    await expectUnitValue(page, 'Foot-Candles', 92.90304);
    await expectUnitValue(page, 'Nox', 1000000);
    await expectUnitValue(page, 'Phot', 0.1);
    await expectUnitValue(page, 'Flame', 23.22576);
  });
});