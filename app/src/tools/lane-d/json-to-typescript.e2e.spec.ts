import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const jsonInput = (page: Page) => page.getByPlaceholder('Put your json string here...');
const output = (page: Page) => page.getByTestId('area-content').last();
const option = (page: Page, label: string) => page.locator('.n-checkbox').filter({ hasText: label });
const rootNameInput = (page: Page) =>
  page.locator('.c-input-text').filter({ hasText: 'Root Name' }).locator('input');

async function outputText(page: Page): Promise<string> {
  return (await output(page).innerText()).replace(/\r/g, '');
}

async function expectOutputContains(page: Page, expected: string | RegExp) {
  await expect
    .poll(async () => {
      const text = await outputText(page);
      return typeof expected === 'string' ? text.includes(expected) : expected.test(text);
    })
    .toBe(true);
}

async function expectOutputNotContains(page: Page, unexpected: string | RegExp) {
  await expect
    .poll(async () => {
      const text = await outputText(page);
      return typeof unexpected === 'string' ? text.includes(unexpected) : unexpected.test(text);
    })
    .toBe(false);
}

async function toggleOption(page: Page, label: string, checked: boolean) {
  const box = option(page, label);
  await box.click();
  if (checked) {
    await expect(box).toHaveClass(/n-checkbox--checked/);
  } else {
    await expect(box).not.toHaveClass(/n-checkbox--checked/);
  }
}

test.describe('Tool - JSON to TypeScript', () => {
  test('generates TypeScript, renames the root, downloads the code and validates JSON', async ({ page }) => {
    await page.goto('/json-to-typescript');
    await expect(page).toHaveTitle('Json to Typescript - Virki OS');

    await expectOutputContains(page, 'export interface MyType {');
    await expectOutputContains(page, 'a: string;');
    await expectOutputContains(page, 'arr: number[];');
    await expectOutputContains(page, 'nested: Nested;');
    await expectOutputContains(page, 'export interface Nested {');
    await expectOutputContains(page, 'a: number;');
    await expectOutputContains(page, 'b: string;');
    await expectOutputContains(page, 'export class Convert {');
    await expectOutputContains(page, 'public static toMyType(json: string): MyType {');
    await expectOutputContains(page, 'function invalidValue(');

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('output.ts');
    const downloaded = (await readFile((await download.path())!, 'utf8')).replace(/\r/g, '');
    expect(downloaded).toContain('export interface MyType {');
    expect(downloaded).toContain('public static toMyType(json: string): MyType {');
    await expect.poll(async () => downloaded.trim()).toBe((await outputText(page)).trim());

    await expect(rootNameInput(page)).toHaveValue('MyType');
    await rootNameInput(page).fill('ApiResponse');
    await expectOutputContains(page, 'export interface ApiResponse {');
    await expectOutputContains(page, 'public static toApiResponse(json: string): ApiResponse {');
    await expectOutputContains(page, 'public static apiResponseToJson(value: ApiResponse): string {');
    await expectOutputNotContains(page, 'export interface MyType {');

    await jsonInput(page).fill('{ "broken": ');
    await expect(page.getByText('Provided JSON is not valid.', { exact: true })).toBeVisible();
    await expectOutputNotContains(page, 'export interface ApiResponse {');

    await jsonInput(page).fill('{"ok": true}');
    await expect(page.getByText('Provided JSON is not valid.', { exact: true })).toHaveCount(0);
    await expectOutputContains(page, 'export interface ApiResponse {');
    await expectOutputContains(page, 'ok: boolean;');
  });

  test('applies naming, member, type and interface-only options', async ({ page }) => {
    await page.goto('/json-to-typescript');
    await jsonInput(page).fill('{"first-name":"Ada","nested-value":{"post-code":75001}}');

    await expectOutputContains(page, '"first-name": string;');
    await expectOutputContains(page, '"nested-value": NestedValue;');
    await expectOutputContains(page, '"post-code": number;');

    await toggleOption(page, 'Transform Property Names to JavaScripty', true);
    await expectOutputContains(page, 'firstName: string;');
    await expectOutputContains(page, 'nestedValue: NestedValue;');
    await expectOutputContains(page, 'postCode: number;');
    await expectOutputContains(page, 'json: "first-name", js: "firstName"');
    await expectOutputNotContains(page, '"first-name": string;');

    await toggleOption(page, 'Use Readonly Type Members', true);
    await expectOutputContains(page, 'readonly firstName: string;');
    await expectOutputContains(page, 'readonly postCode: number;');

    await toggleOption(page, 'Make All Properties Optional', true);
    await expectOutputContains(page, 'readonly firstName?: string;');
    await expectOutputContains(page, 'readonly nestedValue?: NestedValue;');
    await expectOutputContains(page, 'readonly postCode?: number;');

    await toggleOption(page, 'Use Types Instead of Interfaces', true);
    await expectOutputContains(page, 'export type MyType = {');
    await expectOutputContains(page, 'export type NestedValue = {');
    await expectOutputNotContains(page, 'export interface');

    await toggleOption(page, 'Use Interfaces Only', true);
    await expectOutputNotContains(page, 'export class Convert');
    await expectOutputNotContains(page, 'function cast');
    await expectOutputNotContains(page, 'public static toMyType');
    await expectOutputContains(page, 'export type MyType = {');
    await expectOutputContains(page, 'readonly firstName?: string;');
  });

  test('applies enum, union and runtime verification options', async ({ page }) => {
    await page.goto('/json-to-typescript');
    await jsonInput(page).fill(
      JSON.stringify({
        items: [1, 'x'],
        colors: ['red', 'red', 'red', 'red', 'red', 'green', 'green', 'green', 'green', 'green'],
        status: ['active', 'active', 'active', 'active', 'active', 'active', 'active', 'active', 'active', 'active'],
      }),
    );

    await expectOutputContains(page, /items: Array<(?:number \| string|string \| number)>;/);
    await expectOutputContains(page, 'export enum ');
    await expectOutputContains(page, 'Red = "red",');
    await expectOutputContains(page, 'Green = "green",');
    await expectOutputContains(page, 'Active = "active",');
    await expectOutputContains(page, 'function invalidValue(');
    await expectOutputContains(page, 'cast(JSON.parse(json), r("MyType"))');
    await expectOutputNotContains(page, 'export type ');

    await toggleOption(page, 'Explicitly Name Unions', true);
    await expectOutputContains(page, /export type \w+ = (?:number \| string|string \| number);/);
    await expectOutputContains(page, /items: \w+\[\];/);
    await expectOutputNotContains(page, 'items: Array<');

    await toggleOption(page, 'Explicitly Name Unions', false);
    await expectOutputContains(page, /items: Array<(?:number \| string|string \| number)>;/);

    await toggleOption(page, 'Use Union Type Instead of Enum', true);
    await expectOutputNotContains(page, 'export enum ');
    await expectOutputContains(page, /export type \w+ = (?:"green" \| "red"|"red" \| "green");/);
    await expectOutputContains(page, /export type \w+ = "active";/);

    await toggleOption(page, 'Use Union Type Instead of Enum', false);
    await expectOutputContains(page, 'export enum ');
    await expectOutputContains(page, 'Active = "active",');

    await toggleOption(page, 'Use String Instead of Enum for Single Value Enums', true);
    await expectOutputContains(page, 'status: "active"[];');
    await expectOutputNotContains(page, 'Active = "active",');
    await expectOutputContains(page, 'export enum ');
    await expectOutputContains(page, 'Red = "red",');

    await toggleOption(page, 'Verify JSON.parse results at runtime', false);
    await expectOutputNotContains(page, 'function invalidValue(');
    await expectOutputContains(page, 'return JSON.parse(json);');
    await expectOutputContains(page, 'export interface MyType {');
    await expectOutputContains(page, 'export enum ');
  });
});