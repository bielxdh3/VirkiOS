import { type Page, expect, test } from '@playwright/test';
import picomatch from 'picomatch';

test.describe('Tool - Security checklist', () => {
  const stat = (page: Page, label: string) =>
    page
      .locator('.n-statistic')
      .filter({ has: page.locator('.n-statistic__label').filter({ hasText: new RegExp(`^${label}$`) }) })
      .locator('.n-statistic-value');
  const category = (page: Page, title: string) =>
    page.getByRole('button', { name: new RegExp(`^${title}`) });
  const items = (page: Page) => page.locator('.checklist-item');
  const filter = (page: Page, label: string) =>
    page.locator('.n-radio-button').getByText(label, { exact: true });
  const reset = async (page: Page) => {
    await page.getByRole('button', { name: 'Reset Checklist', exact: true }).click();
    const action = page.locator('.n-popconfirm__action');
    await expect(action).toBeVisible();
    await action.locator('button').last().click();
  };

  test('shows the full offline catalog and lets checking, ignoring, filtering, details and reset change it', async ({
    page,
  }) => {
    await page.goto('/security-checklist');
    await expect(page.getByRole('heading', { name: 'Authentication', exact: true })).toBeVisible();

    await expect(stat(page, 'Total')).toHaveText('258');
    await expect(stat(page, 'Checked')).toHaveText('0');
    await expect(stat(page, 'Ignored')).toHaveText('0');
    await expect(stat(page, 'Unchecked')).toHaveText('258');
    await expect(page.locator('.category-button')).toHaveCount(12);
    await expect(category(page, 'Authentication')).toContainText('0/21');
    await expect(category(page, 'Web Browsing')).toContainText('0/39');
    await expect(items(page)).toHaveCount(21);

    const first = items(page).nth(0);
    const second = items(page).nth(1);
    await expect(first).toContainText('Use a Strong Password');
    await expect(second).toContainText("Don't reuse Passwords");

    await first.locator('.n-checkbox').click();
    await expect(stat(page, 'Checked')).toHaveText('1');
    await expect(stat(page, 'Ignored')).toHaveText('0');
    await expect(stat(page, 'Unchecked')).toHaveText('257');
    await expect(category(page, 'Authentication')).toContainText('1/21');
    await expect(first.locator('.n-checkbox')).toHaveClass(/n-checkbox--checked/);

    await filter(page, 'Show Checked').click();
    await expect(items(page)).toHaveCount(1);
    await expect(items(page).first()).toContainText('Use a Strong Password');
    await filter(page, 'Show Unchecked').click();
    await expect(items(page)).toHaveCount(20);
    await expect(items(page).first()).toContainText("Don't reuse Passwords");

    await filter(page, 'Show All').click();
    await expect(items(page)).toHaveCount(21);

    await second.locator('.n-switch').click();
    await expect(stat(page, 'Checked')).toHaveText('1');
    await expect(stat(page, 'Ignored')).toHaveText('1');
    await expect(stat(page, 'Unchecked')).toHaveText('256');
    await expect(category(page, 'Authentication')).toContainText('1/20');
    await expect(second.locator('.line-through')).toHaveText("Don't reuse Passwords");
    await expect(second.locator('.n-checkbox')).toHaveClass(/n-checkbox--disabled/);

    await filter(page, 'Show Ignored').click();
    await expect(items(page)).toHaveCount(1);
    await expect(items(page).first()).toContainText("Don't reuse Passwords");

    await filter(page, 'Show All').click();
    await items(page).nth(0).locator('.n-switch').click();
    await expect(stat(page, 'Checked')).toHaveText('0');
    await expect(stat(page, 'Ignored')).toHaveText('2');
    await expect(category(page, 'Authentication')).toContainText('0/19');

    await items(page).nth(0).locator('.n-switch').click();
    await expect(stat(page, 'Checked')).toHaveText('0');
    await expect(stat(page, 'Ignored')).toHaveText('1');

    await filter(page, 'Show Ignored').click();
    await expect(items(page)).toHaveCount(1);
    await items(page).nth(0).locator('.n-switch').click();
    await expect(stat(page, 'Ignored')).toHaveText('0');
    await expect(stat(page, 'Unchecked')).toHaveText('258');

    await filter(page, 'Show All').click();
    await items(page).nth(2).getByText('Use a Secure Password Manager', { exact: true }).click();
    await expect(items(page).nth(2).locator('.checklist-details')).toBeVisible();
    await expect(items(page).nth(2).locator('.checklist-details')).toContainText('password manager');
    await items(page).nth(2).getByText('Use a Secure Password Manager', { exact: true }).click();
    await expect(items(page).nth(2).locator('.checklist-details')).toBeHidden();

    await category(page, 'Email').click();
    await expect(page.getByRole('heading', { name: 'Email', exact: true })).toBeVisible();
    await expect(items(page)).toHaveCount(21);
    await items(page).nth(0).locator('.n-checkbox').click();
    await expect(stat(page, 'Checked')).toHaveText('1');
    await expect(category(page, 'Email')).toContainText('1/21');

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Authentication', exact: true })).toBeVisible();
    await expect(stat(page, 'Checked')).toHaveText('1');
    await expect(category(page, 'Email')).toContainText('1/21');
    await category(page, 'Email').click();
    await expect(items(page).nth(0).locator('.n-checkbox')).toHaveClass(/n-checkbox--checked/);

    await reset(page);
    await expect(stat(page, 'Checked')).toHaveText('0');
    await expect(stat(page, 'Ignored')).toHaveText('0');
    await expect(stat(page, 'Unchecked')).toHaveText('258');
    await expect(category(page, 'Authentication')).toContainText('0/21');
    await expect(category(page, 'Email')).toContainText('0/21');
  });
});

test.describe('Tool - Picomatch tester', () => {
  const formItem = (page: Page, label: string) =>
    page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
  const pattern = (page: Page) => formItem(page, 'Pattern:').locator('input');
  const regex = (page: Page) => formItem(page, 'Generated Regex:').locator('input');
  const lines = (page: Page) => formItem(page, 'Test Lines (one per line):').locator('textarea');
  const results = (page: Page) => page.locator('.pico-batch-results .batch-line');
  const option = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });

  async function setInputs(page: Page, patternValue: string, lineValues: string[]) {
    await pattern(page).fill(patternValue);
    await lines(page).fill(lineValues.join('\n'));
    await expect(results(page)).toHaveCount(lineValues.length);
  }

  async function expectRegex(page: Page, patternValue: string, options: Parameters<typeof picomatch.makeRe>[1]) {
    const expected = picomatch.makeRe(patternValue, options);
    await expect(regex(page)).toHaveValue(String(expected));
  }

  async function expectMatches(page: Page, states: boolean[]) {
    for (const [index, matched] of states.entries()) {
      const row = results(page).nth(index);
      if (matched) {
        await expect(row.locator('.hit')).toHaveCount(1);
        await expect(row.locator('.no-match')).toHaveCount(0);
      } else {
        await expect(row.locator('.hit')).toHaveCount(0);
        await expect(row.locator('.no-match')).toHaveCount(1);
      }
    }
  }

  test('shows the default regex and matching lines, then updates every option and the tested lines', async ({ page }) => {
    const defaults = { nocase: false, dot: false, noext: false, noglobstar: false, contains: false, strictSlashes: false };
    await page.goto('/picomatch-tester');
    await expect(pattern(page)).toHaveValue('*.js');
    await expectRegex(page, '*.js', defaults);
    await expect(results(page)).toHaveCount(4);
    await expectMatches(page, [true, false, false, false]);
    await expect(results(page).nth(0).locator('.hit')).toHaveText('index.js');
    await expect(results(page).nth(1).locator('.no-match')).toHaveText('foo.txt');

    await setInputs(page, '**/*.js', ['index.js', 'src/app.js', '.hidden.js', 'SRC/APP.JS', 'foo.txt']);
    await expectRegex(page, '**/*.js', defaults);
    await expectMatches(page, [true, true, false, false, false]);
    await expect(results(page).nth(1).locator('.hit')).toHaveText('src/app.js');

    await option(page, 'Case insensitive').click();
    const nocase = { ...defaults, nocase: true };
    await expectRegex(page, '**/*.js', nocase);
    await expectMatches(page, [true, true, false, true, false]);

    await option(page, 'Match dotfiles').click();
    const dot = { ...nocase, dot: true };
    await expectRegex(page, '**/*.js', dot);
    await expectMatches(page, [true, true, true, true, false]);

    await option(page, 'No nested directories with globstars (**)').click();
    const noglobstar = { ...dot, noglobstar: true };
    await expectRegex(page, '**/*.js', noglobstar);
    const noglobstarStates = ['index.js', 'src/app.js', '.hidden.js', 'SRC/APP.JS', 'foo.txt'].map(line =>
      picomatch('**/*.js', noglobstar)(line),
    );
    expect(noglobstarStates).toEqual([true, true, true, true, false]);
    await expectMatches(page, noglobstarStates);

    await setInputs(page, '+(foo|bar).js', ['foo.js', 'bar.js', 'baz.js']);
    await expectRegex(page, '+(foo|bar).js', noglobstar);
    const extglobStates = ['foo.js', 'bar.js', 'baz.js'].map(line => picomatch('+(foo|bar).js', noglobstar)(line));
    expect(extglobStates).toEqual([true, true, false]);
    await expectMatches(page, extglobStates);

    await option(page, 'No Extglob (like +(a|b))').click();
    const noext = { ...noglobstar, noext: true };
    await expectRegex(page, '+(foo|bar).js', noext);
    const noextStates = ['foo.js', 'bar.js', 'baz.js'].map(line => picomatch('+(foo|bar).js', noext)(line));
    expect(noextStates).toEqual([false, false, false]);
    await expectMatches(page, noextStates);

    await setInputs(page, 'app.js', ['app.js', 'src/app.js', 'my-app.js']);
    await expectRegex(page, 'app.js', noext);
    await expectMatches(page, [true, false, false]);

    for (const name of [
      'Case insensitive',
      'Match dotfiles',
      'No nested directories with globstars (**)',
      'No Extglob (like +(a|b))',
    ]) {
      await option(page, name).click();
    }
    const contains = { ...defaults, contains: true };
    await option(page, 'Allows glob to match any part of the given string(s)').click();
    await expectRegex(page, 'app.js', contains);
    const containsStates = ['app.js', 'src/app.js', 'my-app.js'].map(line => picomatch('app.js', contains)(line));
    expect(containsStates).toEqual([true, true, true]);
    await expectMatches(page, containsStates);

    await setInputs(page, '*', ['foo', 'foo/', '.env']);
    await option(page, 'Allows glob to match any part of the given string(s)').click();
    await expectRegex(page, '*', defaults);
    await expectMatches(page, [true, true, false]);

    await option(page, "Don't match trailing slashes with single stars").click();
    const strict = { ...defaults, strictSlashes: true };
    await expectRegex(page, '*', strict);
    const strictStates = ['foo', 'foo/', '.env'].map(line => picomatch('*', strict)(line));
    expect(strictStates).toEqual([true, false, false]);
    await expectMatches(page, strictStates);
  });
});