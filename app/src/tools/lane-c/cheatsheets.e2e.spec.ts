import { expect, test } from '@playwright/test';

test.describe('Tool - Bash memo', () => {
  test('shows the exact starter script', async ({ page }) => {
    await page.goto('/bash-memo');

    await expect(page.locator('pre code').first()).toHaveText('#!/usr/bin/env bash\nset -euo pipefail');
  });
});

test.describe('Tool - chmod memo', () => {
  test('shows the exact command syntax', async ({ page }) => {
    await page.goto('/chmod-memo');

    await expect(page.locator('pre code').first()).toHaveText('chmod [options] <mode> <file>...');
  });
});

test.describe('Tool - jq memo', () => {
  test('shows the exact starter filters', async ({ page }) => {
    await page.goto('/jq-memo');

    await expect(page.locator('pre code').first()).toHaveText(
      "# pretty-print a file\njq . data.json\n\n# read from a pipe\ncurl -s https://api.example.com/users | jq '.[] | .name'",
    );
  });
});

test.describe('Tool - JSONPath memo', () => {
  test('shows the exact example of selecting a book title', async ({ page }) => {
    await page.goto('/jsonpath-memo');

    await expect(page.getByText('$.store.book[0].title', { exact: true })).toBeVisible();
  });
});

test.describe('Tool - ZFS pool memo', () => {
  test('shows the exact single-disk pool creation command', async ({ page }) => {
    await page.goto('/zpool-memo');

    await expect(page.locator('pre code').first()).toContainText('zpool create mypool /dev/disk/by-id/<disk>');
  });
});
