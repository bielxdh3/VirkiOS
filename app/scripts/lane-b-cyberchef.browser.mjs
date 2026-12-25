import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '@playwright/test';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');

async function assertCyberChefOutput(operationName, input, expectedOutput) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: 'pt-BR', serviceWorkers: 'block' });
  const pageErrors = [];
  const consoleErrors = [];
  try {
    await context.addInitScript(() => {
      try {
        window.localStorage.setItem('locale', 'pt');
      } catch {
        // CyberChef may create data-URL documents where storage is unavailable.
      }
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    const response = await page.goto(`${baseUrl}/cyberchef/`, {
      waitUntil: 'domcontentloaded',
      timeout: 120_000,
    });
    assert.equal(response?.status(), 200, 'CyberChef should load successfully');
    await page.waitForFunction(() => {
      const categories = document.getElementById('categories');
      const panes = ['operations', 'recipe', 'input', 'output'].map((id) => document.getElementById(id));
      return categories?.children.length > 0 && panes.every((pane) => {
        const bounds = pane?.getBoundingClientRect();
        return bounds && bounds.width > 80 && bounds.height > 80;
      });
    }, undefined, { timeout: 60_000 });

    const operationSearch = page.locator('#search');
    // CyberChef searches on keyup, which fill() never fires.
    await operationSearch.pressSequentially(operationName);
    const operation = page.locator(`#search-results li.operation[data-vk-operation="${operationName}"]`);
    const diagnosticState = async () => page.evaluate(() => ({
      searchText: document.querySelector('#search')?.value,
      searchResults: [...document.querySelectorAll('#search-results li.operation')].map((item) => ({
        operation: item.getAttribute('data-vk-operation'),
        label: item.querySelector('.vk-op-label')?.textContent,
        html: item.outerHTML,
      })),
      recipe: [...document.querySelectorAll('#rec-list .op-title')].map((item) => ({
        operation: item.getAttribute('data-vk-operation'),
        text: item.textContent,
      })),
    }));
    try {
      await operation.waitFor({ state: 'visible', timeout: 10_000 });
    } catch (error) {
      throw new Error(`CyberChef operation ${operationName} was not available; state=${JSON.stringify(await diagnosticState())}; pageErrors=${JSON.stringify(pageErrors)}; consoleErrors=${JSON.stringify(consoleErrors)}; waitError=${error.message}`);
    }
    await operationSearch.press('ArrowDown');
    await operationSearch.press('Enter');
    try {
      await page.waitForFunction((name) => {
        const operations = [...document.querySelectorAll('#rec-list .op-title')];
        return operations.length === 1 && operations[0].getAttribute('data-vk-operation') === name;
      }, operationName, { timeout: 10_000 });
    } catch (error) {
      throw new Error(`CyberChef did not add exactly one ${operationName} operation; state=${JSON.stringify(await diagnosticState())}; pageErrors=${JSON.stringify(pageErrors)}; consoleErrors=${JSON.stringify(consoleErrors)}; waitError=${error.message}`);
    }

    const inputEditor = page.locator('#input-text .cm-content');
    await inputEditor.click();
    await inputEditor.pressSequentially(input);
    assert.equal((await inputEditor.innerText()).trim(), input);
    await page.getByRole('button', { name: 'Processar receita', exact: true }).click();
    try {
      await page.waitForFunction((expected) =>
        document.querySelector('#output-text .cm-content')?.textContent.trim() === expected,
      expectedOutput, { timeout: 10_000 });
    } catch (error) {
      const state = await page.evaluate(() => ({
        input: document.querySelector('#input-text .cm-content')?.textContent,
        output: document.querySelector('#output-text .cm-content')?.textContent,
        recipe: [...document.querySelectorAll('#rec-list .op-title')].map((item) => item.getAttribute('data-vk-operation')),
        bakeDisabled: document.querySelector('#bake')?.disabled,
      }));
      throw new Error(`CyberChef output did not match ${JSON.stringify(expectedOutput)}; state=${JSON.stringify(state)}; pageErrors=${JSON.stringify(pageErrors)}; consoleErrors=${JSON.stringify(consoleErrors)}; waitError=${error.message}`);
    }

    assert.equal(await page.locator('#output-text .cm-content').innerText(), expectedOutput);
    assert.deepEqual(pageErrors, [], 'CyberChef should process the fixture without uncaught JavaScript errors');
  } finally {
    try {
      await context.close();
    } finally {
      await browser.close();
    }
  }
}

test('CyberChef To Base64 returns the exact encoding for a known string', { timeout: 120_000 }, async () => {
  await assertCyberChefOutput('To Base64', 'Ola Virki', 'T2xhIFZpcmtp');
});

test('CyberChef From Base64 returns the exact original string', { timeout: 120_000 }, async () => {
  await assertCyberChefOutput('From Base64', 'T2xhIFZpcmtp', 'Ola Virki');
});
