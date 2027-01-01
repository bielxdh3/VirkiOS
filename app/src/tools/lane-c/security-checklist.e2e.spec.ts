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

