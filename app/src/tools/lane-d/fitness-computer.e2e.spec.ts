import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) }).first();
const numberInput = (page: Page, label: string) =>
  formItem(page, label).locator('.n-input-number input').first();
const resultInput = (page: Page, label: string) =>
  page
    .locator('.c-input-text')
    .filter({ has: page.locator('label', { hasText: label }) })
    .locator('input')
    .first();
const alert = (page: Page) => page.locator('.n-alert');

async function setNumber(page: Page, label: string, value: string) {
  const input = numberInput(page, label);
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

async function clearNumber(page: Page, label: string) {
  const input = numberInput(page, label);
  await input.fill('');
  await input.blur();
}

async function chooseFormula(page: Page, label: string) {
  const select = formItem(page, 'Formula:').locator('.n-select');
  await select.click();
  const option = page.locator('.n-base-select-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(select.locator('.n-base-selection')).toContainText(label);
}

async function chooseActivity(page: Page, label: string) {
  const select = formItem(page, 'Activity Level:').locator('.n-select');
  await select.click();
  const option = page.locator('.n-base-select-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(select.locator('.n-base-selection')).toContainText(label);
}

async function chooseRadio(page: Page, label: string) {
  const radio = page.locator('.n-radio').filter({ has: page.getByText(label, { exact: true }) });
  await expect(radio).toHaveCount(1);
  await radio.click();
}

async function expectResult(page: Page, label: string, value: string) {
  await expect(resultInput(page, label)).toHaveValue(value);
}

test.describe('Tool - Fitness computer', () => {
  test('computes BMR and TDEE for both genders and every activity level', async ({ page }) => {
    await page.goto('/fitness-computer');
    await expect(page).toHaveTitle('Fitness Computer - Virki OS');

    await expectResult(page, 'BMR (kcal/day):', '1730');
    await chooseRadio(page, 'Female');
    await expectResult(page, 'BMR (kcal/day):', '1564');
    await chooseRadio(page, 'Male');
    await expectResult(page, 'BMR (kcal/day):', '1730');

    await chooseFormula(page, 'TDEE/Calories');
    await expectResult(page, 'TDEE/Calories (kcal/day):', '2682');
    for (const [label, tdee] of [
      ['Sedentary: little or no exercise', '2076'],
      ['Light: exercise 1-3 times/week', '2379'],
      ['Moderate: exercise 4-5 times/week', '2682'],
      ['Active: daily exercise or intense exercise 3-4 times/week', '2984'],
      ['Very Active: intense exercise 6-7 times/week', '3287'],
      ['Extra Active: very intense exercise daily, or physical job', '3633'],
    ] as const) {
      await chooseActivity(page, label);
      await expectResult(page, 'TDEE/Calories (kcal/day):', tdee);
    }
  });

  test('computes BMI, healthy range and every BMI category', async ({ page }) => {
    await page.goto('/fitness-computer');
    await chooseFormula(page, 'BMI:');

    await expectResult(page, 'BMI:', '23.10');
    await expectResult(page, 'BMI Category:', 'Normal');
    await expectResult(page, 'Healthy Range (min):', '59.9');
    await expectResult(page, 'Healthy Range (max):', '80.7');

    for (const [weight, bmi, category] of [
      ['50', '15.40', 'Severe underweight'],
      ['52', '16.00', 'Moderate underweight'],
      ['58', '17.90', 'Mild underweight'],
      ['75', '23.10', 'Normal'],
      ['90', '27.80', 'Overweight'],
      ['105', '32.40', 'Obese class I'],
      ['120', '37.00', 'Obese class II'],
      ['135', '41.70', 'Obese class III'],
    ] as const) {
      await setNumber(page, 'Weight (kg):', weight);
      await expectResult(page, 'BMI:', bmi);
      await expectResult(page, 'BMI Category:', category);
      await expectResult(page, 'Healthy Range (min):', '59.9');
      await expectResult(page, 'Healthy Range (max):', '80.7');
    }
  });

  test('computes ideal weight in kilograms and converts both inputs and results to pounds', async ({ page }) => {
    await page.goto('/fitness-computer');
    await chooseFormula(page, 'Ideal Weight:');

    await expectResult(page, 'Ideal Weight:', '74.1');
    await expectResult(page, '— (Devine 1974):', '75.0');
    await expectResult(page, '— (Hamwi 1964):', '77.3');
    await expectResult(page, '— (Miller 1983):', '71.5');
    await expectResult(page, '— (Robinson 1983):', '72.6');

    await chooseRadio(page, 'Female');
    await expectResult(page, 'Ideal Weight:', '68.8');
    await expectResult(page, '— (Devine 1974):', '70.5');
    await expectResult(page, '— (Hamwi 1964):', '69.4');
    await expectResult(page, '— (Miller 1983):', '67.9');
    await expectResult(page, '— (Robinson 1983):', '67.5');

    await chooseRadio(page, 'Male');
    await chooseRadio(page, 'US (lbs, inches)');
    await expect(numberInput(page, 'Height (in):')).toHaveValue('70.87');
    await expect(numberInput(page, 'Weight (lbs):')).toHaveValue('165.35');
    await expectResult(page, 'Ideal Weight:', '163.4');
    await expectResult(page, '— (Robinson 1983):', '160.3');
    await expectResult(page, '— (Miller 1983):', '157.6');
    await expectResult(page, '— (Hamwi 1964):', '170.4');

    await chooseRadio(page, 'Metric (kg, cm)');
    await expect(numberInput(page, 'Height (cm):')).toHaveValue('180.01');
    await expect(numberInput(page, 'Weight (kg):')).toHaveValue('75');
    await expectResult(page, 'Ideal Weight:', '74.1');
  });

  test('computes US Navy and BMI-derived body fat for both genders, including US unit conversions', async ({ page }) => {
    await page.goto('/fitness-computer');
    await chooseFormula(page, 'Body Fat (US Navy)');

    await expectResult(page, 'Body Fat (%):', '10.3');
    await expectResult(page, 'Fat Mass:', '7.7');
    await expectResult(page, 'Lean Mass:', '67.3');
    await expect(numberInput(page, 'Neck (cm):')).toHaveValue('40');
    await expect(numberInput(page, 'Waist (cm):')).toHaveValue('80');
    await expect(formItem(page, 'Hip (cm):')).toHaveCount(0);

    await chooseRadio(page, 'Female');
    await expect(numberInput(page, 'Hip (cm):')).toHaveValue('95');
    await expectResult(page, 'Body Fat (%):', '22.1');
    await expectResult(page, 'Fat Mass:', '16.6');
    await expectResult(page, 'Lean Mass:', '58.4');

    await chooseRadio(page, 'US (lbs, inches)');
    await expect(numberInput(page, 'Neck (in):')).toHaveValue('15.75');
    await expect(numberInput(page, 'Waist (in):')).toHaveValue('31.5');
    await expect(numberInput(page, 'Hip (in):')).toHaveValue('37.4');
    await expectResult(page, 'Body Fat (%):', '22.1');
    await expectResult(page, 'Fat Mass:', '36.6');
    const usLeanMass = Number(await resultInput(page, 'Lean Mass:').inputValue());
    expect(usLeanMass).toBeGreaterThan(120);
    expect(usLeanMass).toBeLessThan(130);

    await page.goto('/fitness-computer');
    await chooseFormula(page, 'Body Fat (BMI)');
    await expectResult(page, 'Body Fat (%):', '18.5');
    await expectResult(page, 'Fat Mass:', '13.9');
    await expectResult(page, 'Lean Mass:', '61.1');

    await setNumber(page, 'Age:', '40');
    await expectResult(page, 'Body Fat (%):', '20.8');
    await expectResult(page, 'Fat Mass:', '15.6');
    await expectResult(page, 'Lean Mass:', '59.4');

    await chooseRadio(page, 'Female');
    await expectResult(page, 'Body Fat (%):', '31.6');
    await expectResult(page, 'Fat Mass:', '23.7');
    await expectResult(page, 'Lean Mass:', '51.3');
  });

  test('computes maximum heart rate and every zone', async ({ page }) => {
    await page.goto('/fitness-computer');
    await chooseFormula(page, 'Max Heart Rate');

    await expectResult(page, 'Max Heart Rate (bpm):', '187');
    await expectResult(page, 'Zone 1 - Recovery', '94 - 112: Very light activity, warm-up and recovery');
    await expectResult(page, 'Zone 2 - Endurance', '112 - 131: Light aerobic, fat burning, base fitness');
    await expectResult(page, 'Zone 3 - Aerobic', '131 - 150: Moderate aerobic, cardiovascular improvement');
    await expectResult(page, 'Zone 4 - Threshold', '150 - 168: Hard effort, lactate threshold training');
    await expectResult(page, 'Zone 5 - Maximum', '168 - 187: Maximum effort, anaerobic capacity');

    await setNumber(page, 'Age:', '40');
    await expectResult(page, 'Max Heart Rate (bpm):', '180');
    await expectResult(page, 'Zone 1 - Recovery', '90 - 108: Very light activity, warm-up and recovery');
    await expectResult(page, 'Zone 5 - Maximum', '162 - 180: Maximum effort, anaerobic capacity');
  });

  test('shows clear errors for missing and out-of-range values', async ({ page }) => {
    await page.goto('/fitness-computer');
    await expect(alert(page)).toHaveCount(0);

    await clearNumber(page, 'Height (cm):');
    await expect(alert(page)).toHaveText('Enter valid numbers for every required field.');
    await setNumber(page, 'Height (cm):', '0');
    await expect(alert(page)).toHaveText('Height and weight must be greater than zero.');
    await setNumber(page, 'Height (cm):', '180');
    await expect(alert(page)).toHaveCount(0);
    await expectResult(page, 'BMR (kcal/day):', '1730');

    await setNumber(page, 'Age:', '121');
    await expect(alert(page)).toHaveText('Age must be between 1 and 120.');
    await setNumber(page, 'Age:', '30');
    await expect(alert(page)).toHaveCount(0);

    await chooseFormula(page, 'Body Fat (US Navy)');
    await setNumber(page, 'Waist (cm):', '40');
    await expect(alert(page)).toHaveText(
      'Neck, waist and hip (for women) must be positive, and the waist must be larger than the neck.',
    );
    await expect(resultInput(page, 'Body Fat (%):')).toHaveCount(0);
    await setNumber(page, 'Waist (cm):', '75');
    await expect(alert(page)).toHaveCount(0);
    await expectResult(page, 'Body Fat (%):', '5.6');
    await expectResult(page, 'Fat Mass:', '4.2');
    await expectResult(page, 'Lean Mass:', '70.8');

    await chooseRadio(page, 'Female');
    await setNumber(page, 'Hip (cm):', '0');
    await expect(alert(page)).toHaveText(
      'Neck, waist and hip (for women) must be positive, and the waist must be larger than the neck.',
    );
    await expect(resultInput(page, 'Body Fat (%):')).toHaveCount(0);
    await setNumber(page, 'Hip (cm):', '95');
    await expect(alert(page)).toHaveCount(0);
  });
});