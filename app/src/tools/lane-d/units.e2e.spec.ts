import { type Page, expect, test } from '@playwright/test';

// Factors are the size of each unit in the converter's base unit, from the SI and international definitions.
const SI: Record<string, number> = { P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, da: 1e1, d: 1e-1, c: 1e-2, m: 1e-3, micro: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15 };

function prefixed(symbol: string, micro = 'µ', power = 1, base = 1) {
  return Object.fromEntries(
    Object.entries(SI).map(([prefix, factor]) => [`${prefix === 'micro' ? micro : prefix}${symbol}`, base * factor ** power]),
  );
}

const LBF = 4.4482216152605;
const LONG_TON = 1016046.9088;
const SHORT_TON = 907184.74;

const converters: { route: string; base: string; units: Record<string, number> }[] = [
  {
    route: 'speed-converter',
    base: 'm/s',
    units: { 'km/h': 1 / 3.6, 'mi/h': 0.44704, knot: 1852 / 3600, 'ft/s': 0.3048 },
  },
  {
    route: 'pressure-converter',
    base: 'Pa',
    units: {
      ...prefixed('Pa', 'μ'),
      bar: 1e5,
      ...prefixed('bar', 'μ', 1, 1e5),
      Torr: 101325 / 760,
      mTorr: 101325 / 760000,
      atm: 101325,
      psi: 6894.757293168,
      'lbf/in2': 6894.757293168,
    },
  },
  {
    route: 'power-converter',
    base: 'W',
    units: { ...prefixed('W', 'μ'), horsepower: 745.69987158227, hp: 745.69987158227 },
  },
  {
    route: 'mass-converter',
    base: 'g',
    units: {
      ...prefixed('g', 'μ'),
      tonne: 1e6,
      t: 1e6,
      kt: 1e9,
      Mt: 1e12,
      Gt: 1e15,
      lb: 453.59237,
      st: 6350.29318,
      oz: 28.349523125,
      'short ton': SHORT_TON,
      'US ton': SHORT_TON,
      'long ton': LONG_TON,
      'imperial ton': LONG_TON,
      'displacement ton': LONG_TON,
    },
  },
  {
    route: 'length-converter',
    base: 'm',
    units: {
      ...prefixed('m'),
      ft: 0.3048,
      in: 0.0254,
      yd: 0.9144,
      mi: 1609.344,
      nmi: 1852,
      ly: 9.4607304725808e15,
      pc: 3.085677581491367e16,
      pica: 0.0254 / 6,
    },
  },
  {
    route: 'force-converter',
    base: 'N',
    units: {
      ...prefixed('N'),
      dyn: 1e-5,
      lbf: LBF,
      kip: 1000 * LBF,
      klb: 1000 * LBF,
      kipf: 1000 * LBF,
      klbf: 1000 * LBF,
      pdl: 0.138254954376,
      kgf: 9.80665,
      kp: 9.80665,
      Mp: 9806.65,
      tf: 9806.65,
      'metric tf': 9806.65,
      'megagram-force': 9806.65,
    },
  },
  {
    route: 'energy-converter',
    base: 'J',
    units: { ...prefixed('J'), Wh: 3600, ...prefixed('Wh', 'µ', 1, 3600) },
  },
  {
    route: 'volume-converter',
    base: 'm³',
    units: {
      ...prefixed('m³', 'µ', 3),
      L: 1e-3,
      Pl: 1e12,
      Tl: 1e9,
      Gl: 1e6,
      Ml: 1e3,
      kL: 1,
      hL: 0.1,
      daL: 0.01,
      dL: 1e-4,
      cL: 1e-5,
      mL: 1e-6,
      µL: 1e-9,
      nL: 1e-12,
      pL: 1e-15,
      fL: 1e-18,
      'mi³': 4168181825.440579584,
      'ac ft': 1233.48183754752,
      'yd³': 0.764554857984,
      'ft³': 0.028316846592,
      'board feet': 0.002359737216,
      'in³': 0.000016387064,
      MTON: 40 * 0.028316846592,
      'imp bbl': 0.16365924,
      'imp bsh': 0.03636872,
      pk: 0.00909218,
      'imp gal': 0.00454609,
      'imp qt': 0.0011365225,
      'imp pt': 0.00056826125,
      'imp fl oz': 0.0000284130625,
      tsp: 0.00000492892159375,
      tbsp: 0.00001478676478125,
      'fl oz': 0.0000295735295625,
      c: 0.0002365882365,
      'US lc': 0.00024,
      pt: 0.000473176473,
      qt: 0.000946352946,
      gal: 0.003785411784,
      'US bsh': 0.03523907016688,
      'US pk': 0.00880976754172,
      'US dry gal': 0.00440488377086,
      'US dry bbl': 7056 * 0.000016387064,
      'US dry qt': 0.001101220942715,
      'US dry pt': 0.0005506104713575,
    },
  },
  {
    route: 'area-converter',
    base: 'm²',
    units: {
      ...prefixed('m²', 'μ', 2),
      ac: 4046.8564224,
      ca: 1,
      da: 10,
      are: 100,
      daa: 1000,
      ha: 10000,
      'ft²': 0.09290304,
      'in²': 0.00064516,
      'yd²': 0.83612736,
      'mi²': 2589988.110336,
    },
  },
];

const field = (page: Page, unit: string) =>
  page
    .locator('.n-input-group')
    .filter({ has: page.locator('.n-input-group-label:last-child').getByText(unit, { exact: true }) })
    .locator('input');

// The largest relative error over every unit, so one failure names each wrong one.
async function wrongUnits(page: Page, expected: Record<string, number>) {
  const wrong: string[] = [];
  for (const [unit, value] of Object.entries(expected)) {
    const shown = await field(page, unit).inputValue();
    if (!(Math.abs(Number(shown) / value - 1) < 1e-4)) {
      wrong.push(`${unit}: expected ${value}, got "${shown}"`);
    }
  }
  return wrong;
}

for (const { route, base, units } of converters) {
  test.describe(`Tool - ${route}`, () => {
    test('converts into every unit, and back from one', async ({ page }) => {
      await page.goto(`/${route}`);
      await page.getByRole('checkbox', { name: 'Exclude SI Prefixes' }).click();
      await field(page, base).fill('2');

      await expect
        .poll(() =>
          wrongUnits(page, Object.fromEntries(Object.entries(units).map(([unit, factor]) => [unit, 2 / factor]))),
        )
        .toEqual([]);

      const [other, factor] = Object.entries(units).at(-1) as [string, number];
      await field(page, other).fill('3');
      await expect.poll(() => wrongUnits(page, { [base]: 3 * factor })).toEqual([]);
    });

    test('asks for a number when the field is emptied', async ({ page }) => {
      await page.goto(`/${route}`);
      await field(page, base).fill('');
      await field(page, base).blur();

      await expect(page.getByText('Enter a valid number.')).toBeVisible();
    });
  });
}
