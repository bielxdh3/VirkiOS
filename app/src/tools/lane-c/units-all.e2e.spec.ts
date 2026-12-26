import { expect, test, type Page } from '@playwright/test';

// Each entry: unit symbol -> size in the converter's base unit, from the published unit definitions.
// `prefixed` lists the rows that "Exclude SI Prefixes" must hide.
interface Converter {
  route: string;
  input: string;
  units: Record<string, number>;
  prefixed: string[];
}

const PREFIXES: [string, number][] = [
  ['P', 1e15],
  ['T', 1e12],
  ['G', 1e9],
  ['M', 1e6],
  ['k', 1e3],
  ['h', 1e2],
  ['da', 1e1],
  ['d', 1e-1],
  ['c', 1e-2],
  ['m', 1e-3],
  ['µ', 1e-6],
  ['n', 1e-9],
  ['p', 1e-12],
  ['f', 1e-15],
];

function si(symbol: string, { power = 1, micro = 'µ', names = {} as Record<string, string> } = {}) {
  return Object.fromEntries(
    PREFIXES.map(([prefix, factor]) => {
      const key = `${prefix === 'µ' ? micro : prefix}${symbol}`;
      return [names[key] ?? key, factor ** power];
    }),
  );
}

const inch = 0.0254;
const foot = 0.3048;
const yard = 0.9144;
const mile = 1609.344;
const usGallon = 231 * inch ** 3;
const impGallon = 0.00454609;
const usBushel = 2150.42 * inch ** 3;
const gForce = 9.80665;
const poundForce = 0.45359237 * gForce;

const squares = si('m²', { power: 2, micro: 'μ' });
const cubes = si('m³', { power: 3 });
const liters = si('L', { names: { PL: 'Pl', TL: 'Tl', GL: 'Gl', ML: 'Ml' } });
const joules = si('J');
const wattHours = Object.fromEntries(Object.entries(si('Wh')).map(([key, value]) => [key, value * 3600]));
const newtons = si('N');
const meters = si('m');
const grams = si('g', { micro: 'μ' });
const watts = si('W', { micro: 'μ' });
const pascals = si('Pa', { micro: 'μ' });
const bars = Object.fromEntries(Object.entries(si('bar', { micro: 'μ' })).map(([key, value]) => [key, value * 1e5]));

const seconds = { s: 1, min: 60, h: 3600 };
type Time = keyof typeof seconds;

function perTime(symbol: string, size: number, times: Time[]) {
  return Object.fromEntries(times.map((time) => [`${symbol}/${time}`, size / seconds[time]]));
}

const all: Time[] = ['s', 'min', 'h'];

const converters: Converter[] = [
  {
    route: '/area-converter',
    input: 'm²',
    units: {
      'm²': 1,
      ...squares,
      ac: 4046.8564224,
      ca: 1,
      da: 10,
      are: 100,
      daa: 1000,
      ha: 10000,
      'ft²': foot ** 2,
      'in²': inch ** 2,
      'yd²': yard ** 2,
      'mi²': mile ** 2,
    },
    // Hectare stays listed: it is an accepted unit under its own name, unlike deciare or decare.
    prefixed: [...Object.keys(squares), 'ca', 'da', 'daa'],
  },
  {
    route: '/energy-converter',
    input: 'J',
    units: { J: 1, ...joules, Wh: 3600, ...wattHours },
    prefixed: [...Object.keys(joules), ...Object.keys(wattHours)],
  },
  {
    route: '/force-converter',
    input: 'N',
    units: {
      N: 1,
      ...newtons,
      dyn: 1e-5,
      lbf: poundForce,
      kip: 1000 * poundForce,
      klb: 1000 * poundForce,
      kipf: 1000 * poundForce,
      klbf: 1000 * poundForce,
      pdl: 0.138254954376,
      kgf: gForce,
      kp: gForce,
      Mp: 1000 * gForce,
      tf: 1000 * gForce,
      'metric tf': 1000 * gForce,
      'megagram-force': 1000 * gForce,
    },
    prefixed: [...Object.keys(newtons), 'kgf', 'kp', 'Mp', 'megagram-force'],
  },
  {
    route: '/length-converter',
    input: 'm',
    units: {
      m: 1,
      ...meters,
      ft: foot,
      in: inch,
      yd: yard,
      mi: mile,
      nmi: 1852,
      ly: 9460730472580800,
      pc: (648000 / Math.PI) * 149597870700,
      pica: inch / 6,
    },
    prefixed: Object.keys(meters),
  },
  {
    route: '/mass-converter',
    input: 'g',
    units: {
      g: 1,
      ...grams,
      tonne: 1e6,
      t: 1e6,
      kt: 1e9,
      Mt: 1e12,
      Gt: 1e15,
      lb: 453.59237,
      st: 6350.29318,
      oz: 28.349523125,
      'short ton': 907184.74,
      'US ton': 907184.74,
      'long ton': 1016046.9088,
      'imperial ton': 1016046.9088,
      'displacement ton': 1016046.9088,
    },
    prefixed: [...Object.keys(grams), 'kt', 'Mt', 'Gt'],
  },
  {
    route: '/power-converter',
    input: 'W',
    units: { W: 1, ...watts, horsepower: 550 * foot * poundForce, hp: 550 * foot * poundForce },
    prefixed: Object.keys(watts),
  },
  {
    route: '/pressure-converter',
    input: 'Pa',
    units: {
      Pa: 1,
      ...pascals,
      bar: 1e5,
      ...bars,
      Torr: 101325 / 760,
      mTorr: 101325 / 760000,
      atm: 101325,
      psi: poundForce / inch ** 2,
      'lbf/in2': poundForce / inch ** 2,
    },
    prefixed: [...Object.keys(pascals), ...Object.keys(bars), 'mTorr'],
  },
  {
    route: '/speed-converter',
    input: 'm/s',
    units: { 'm/s': 1, 'km/h': 1 / 3.6, 'mi/h': 0.44704, knot: 1852 / 3600, 'ft/s': foot },
    prefixed: ['km/h'],
  },
  {
    route: '/volume-converter',
    input: 'm³',
    units: {
      'm³': 1,
      ...cubes,
      L: 0.001,
      ...Object.fromEntries(Object.entries(liters).map(([key, value]) => [key, value / 1000])),
      'mi³': mile ** 3,
      'ac ft': 43560 * foot ** 3,
      'yd³': yard ** 3,
      'ft³': foot ** 3,
      'board feet': 144 * inch ** 3,
      'in³': inch ** 3,
      MTON: 40 * foot ** 3,
      'imp bbl': 36 * impGallon,
      'imp bsh': 8 * impGallon,
      pk: 2 * impGallon,
      'imp gal': impGallon,
      'imp qt': impGallon / 4,
      'imp pt': impGallon / 8,
      'imp fl oz': impGallon / 160,
      tsp: usGallon / 768,
      tbsp: usGallon / 256,
      'fl oz': usGallon / 128,
      c: usGallon / 16,
      'US lc': 0.00024,
      pt: usGallon / 8,
      qt: usGallon / 4,
      gal: usGallon,
      'US bsh': usBushel,
      'US pk': usBushel / 4,
      'US dry gal': usBushel / 8,
      'US dry bbl': 7056 * inch ** 3,
      'US dry qt': usBushel / 32,
      'US dry pt': usBushel / 64,
    },
    prefixed: [...Object.keys(cubes), ...Object.keys(liters)],
  },
  {
    route: '/volume-flow-rate-converter',
    input: 'l/s',
    units: {
      'mm3/s': 1e-9,
      'cm3/s': 1e-6,
      'ml/s': 1e-6,
      'cl/s': 1e-5,
      'dl/s': 1e-4,
      ...perTime('l', 1e-3, all),
      ...perTime('kl', 1, all),
      ...perTime('m3', 1, all),
      'km3/s': 1e9,
      'tsp/s': usGallon / 768,
      'Tbs/s': usGallon / 256,
      ...perTime('in3', inch ** 3, all),
      ...perTime('fl-oz', usGallon / 128, all),
      'cup/s': usGallon / 16,
      ...perTime('pnt', usGallon / 8, all),
      'qt/s': usGallon / 4,
      ...perTime('gal', usGallon, all),
      ...perTime('ft3', foot ** 3, all),
      ...perTime('yd3', yard ** 3, all),
    },
    prefixed: ['mm3/s', 'cm3/s', 'ml/s', 'cl/s', 'dl/s', 'kl/s', 'kl/min', 'kl/h', 'km3/s'],
  },
];

const rows = (page: Page) => page.locator('.n-input-group');

async function shownValues(page: Page) {
  return rows(page).evaluateAll((groups) =>
    Object.fromEntries(
      groups.map((group) => [
        group.lastElementChild?.textContent?.trim() ?? '',
        group.querySelector('input')?.value ?? '',
      ]),
    ),
  );
}

// One assertion over every row, so a failure names all wrong rows at once.
async function expectRows(page: Page, converter: Converter, symbols: string[]) {
  const base = converter.units[converter.input];
  await expect
    .poll(async () => {
      const shown = await shownValues(page);
      const problems = symbols.flatMap((symbol) => {
        const expected = base / converter.units[symbol];
        const value = shown[symbol]?.replaceAll(',', '');
        const matches = !!value && Math.abs(Number(value) - expected) <= Math.abs(expected) * 1e-5;
        return matches ? [] : [`${symbol}: expected ${expected}, shown ${shown[symbol] ?? 'no row'}`];
      });
      const extra = Object.keys(shown).filter((symbol) => !symbols.includes(symbol));
      return [...problems, ...extra.map((symbol) => `${symbol}: row should not be shown`)];
    })
    .toEqual([]);
}

for (const converter of converters) {
  test.describe(`Unit converter ${converter.route}`, () => {
    test('converts to every unit with both SI-prefix settings', async ({ page }) => {
      await page.goto(converter.route);
      const input = rows(page)
        .filter({ has: page.locator('.n-input-group-label:last-child').getByText(converter.input, { exact: true }) })
        .locator('input');
      await input.fill('2');
      await input.fill('1');

      const symbols = Object.keys(converter.units);
      await expectRows(page, converter, symbols.filter((symbol) => !converter.prefixed.includes(symbol)));

      await page.getByRole('checkbox', { name: 'Exclude SI Prefixes', exact: true }).uncheck();
      await expectRows(page, converter, symbols);
    });

    test('shows a clear error when the numeric input is empty', async ({ page }) => {
      await page.goto(converter.route);
      await page.locator('.n-input-number input').first().fill('');
      await expect(page.getByRole('alert')).toHaveText('Enter a valid number.');
      for (const input of await page.locator('.n-input-number input').all()) {
        await expect(input).toHaveValue('');
      }
    });
  });
}

const exactConversions = [
  { route: '/energy-converter', input: 'J', value: '3600', outputs: { kJ: '3.6', Wh: '1' } },
  { route: '/force-converter', input: 'N', value: '9.80665', outputs: { kgf: '1' } },
  { route: '/power-converter', input: 'W', value: '1000', outputs: { kW: '1' } },
];

for (const conversion of exactConversions) {
  test(`${conversion.route} shows exact results for representative units`, async ({ page }) => {
    await page.goto(conversion.route);
    await page.getByRole('checkbox', { name: 'Exclude SI Prefixes', exact: true }).uncheck();

    const source = rows(page)
      .filter({ has: page.locator('.n-input-group-label:last-child').getByText(conversion.input, { exact: true }) })
      .locator('input');
    await expect(source).toHaveCount(1);
    await source.fill(conversion.value);

    for (const [unit, expected] of Object.entries(conversion.outputs)) {
      const output = rows(page)
        .filter({ has: page.locator('.n-input-group-label:last-child').getByText(unit, { exact: true }) })
        .locator('input');
      await expect(output).toHaveCount(1);
      await expect(output).toHaveValue(expected);
    }
  });
}
