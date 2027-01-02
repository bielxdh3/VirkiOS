import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8')).tools as Record<string, any>;
const texts = (tool: string) => en[tool].texts;

async function chooseSelect(page: Page, select: Locator, option: string) {
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select).toContainText(option);
}

interface FakeSerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  getInfo(): { usbVendorId?: number; usbProductId?: number };
}

async function installSerialFake(page: Page) {
  await page.addInitScript(() => {
    const encoder = new TextEncoder();
    const state = {
      getPortsCalls: 0,
      requestPortCalls: 0,
      requestError: null as string | null,
      opens: [] as { id: string; baudRate: number }[],
      closes: [] as string[],
      failOpen: {} as Record<string, number>,
      failClose: {} as Record<string, number>,
      sent: {} as Record<string, string>,
      cancellations: [] as string[],
    };
    const controllers: Record<string, ReadableStreamDefaultController<Uint8Array>> = {};
    const makePort = (id: string, info: { usbVendorId?: number; usbProductId?: number }): FakeSerialPort => {
      let decoder: TextDecoder | null = null;
      const port: FakeSerialPort = {
        open: async (options) => {
          state.opens.push({ id, baudRate: options.baudRate });
          const remaining = state.failOpen[id] ?? 0;
          if (remaining > 0) {
            state.failOpen[id] = remaining - 1;
            throw new Error(`open failed for ${id}`);
          }
          decoder = new TextDecoder();
          port.readable = new ReadableStream<Uint8Array>({
            start(controller) {
              controllers[id] = controller;
            },
            cancel() {
              state.cancellations.push(id);
            },
          });
          port.writable = new WritableStream<Uint8Array>({
            write(chunk) {
              state.sent[id] = (state.sent[id] ?? '') + decoder!.decode(chunk, { stream: true });
            },
          });
        },
        close: async () => {
          state.closes.push(id);
          const remaining = state.failClose[id] ?? 0;
          if (remaining > 0) {
            state.failClose[id] = remaining - 1;
            throw new Error(`close failed for ${id}`);
          }
        },
        readable: null,
        writable: null,
        getInfo: () => info,
      };
      return port;
    };
    const ports = [
      makePort('p1', { usbVendorId: 0x1234, usbProductId: 1 }),
      makePort('p2', {}),
    ];
    const serial = {
      async getPorts() {
        state.getPortsCalls++;
        return ports;
      },
      async requestPort() {
        state.requestPortCalls++;
        if (state.requestError) {
          throw new Error(state.requestError);
        }
        return ports[1]!;
      },
    };
    Object.defineProperty(navigator, 'serial', { configurable: true, value: serial });
    (window as any).__serial = {
      snapshot: () => JSON.parse(JSON.stringify(state)),
      pushData: (id: string, text: string) => {
        controllers[id]!.enqueue(encoder.encode(text));
      },
      failRead: (id: string, message: string) => {
        controllers[id]!.error(new Error(message));
      },
      setRequestError: (message: string | null) => {
        state.requestError = message;
      },
      setFailOpen: (id: string, count: number) => {
        state.failOpen[id] = count;
      },
      setFailClose: (id: string, count: number) => {
        state.failClose[id] = count;
      },
    };
  });
}

async function snapshot(page: Page) {
  return page.evaluate(() => (window as any).__serial.snapshot());
}

async function outputLines(page: Page) {
  return page.locator('.terminal-line').allTextContents();
}

test.describe('serial-console', () => {
  const t = texts('serial-console');
  // vue-i18n unescapes the doubled backslashes from the locale file; the menu shows LF (\n), CR (\r), CRLF (\r\n).
  const lineEndingLabel = (key: 'label-lf-n' | 'label-cr-r' | 'label-crlf-r-n') => t[key].replace(/\\\\/g, '\\');

  test('connects to a port, reads and sends with every baud rate and line ending, and disconnects on unmount', async ({ page }) => {
    await installSerialFake(page);
    await page.goto('/serial-console');
    await expect(page.locator('.c-alert')).toHaveCount(0);
    await expect.poll(async () => (await snapshot(page)).getPortsCalls).toBe(1);
    await expect(page.locator('.terminal-line')).toHaveCount(0);

    const card = page.locator('.n-card').filter({ has: page.locator('.n-card-header__main').getByText(t['title-serial-terminal'], { exact: true }) });
    await expect(card).toHaveCount(1);
    const selects = card.locator('.n-select .n-base-selection');
    await expect(selects).toHaveCount(3);
    const baudSelect = selects.nth(0);
    const endingSelect = selects.nth(1);
    const portSelect = selects.nth(2);
    await expect(baudSelect).toContainText(t['label-9600']);
    await expect(endingSelect).toContainText(lineEndingLabel('label-lf-n'));
    await expect(portSelect).toContainText(t['placeholder-select-port']);

    const connect = page.getByRole('button', { name: t['tag-connect'], exact: true });
    const disconnect = page.getByRole('button', { name: t['tag-disconnect'], exact: true });
    const send = page.getByRole('button', { name: t['tag-send'], exact: true });
    const command = page.getByPlaceholder(t['placeholder-type-a-command'], { exact: true });
    await expect(connect).toBeEnabled();
    await expect(disconnect).toBeDisabled();
    await expect(send).toBeDisabled();
    await expect(command).toBeDisabled();

    await portSelect.click();
    const menu = page.locator('.n-base-select-menu:visible');
    await expect(menu).toHaveCount(1);
    expect((await menu.locator('.n-base-select-option:visible').allInnerTexts()).map((text) => text.trim())).toEqual([
      'Port 1 (4660)',
      'Port 2 (Unknown)',
    ]);
    await menu.locator('.n-base-select-option:visible').getByText('Port 1 (4660)', { exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(portSelect).toContainText('Port 1 (4660)');

    await connect.click();
    await expect.poll(async () => (await snapshot(page)).opens).toEqual([{ id: 'p1', baudRate: 9600 }]);
    await expect.poll(() => outputLines(page)).toEqual(['[Connected]']);
    await expect(connect).toBeDisabled();
    await expect(disconnect).toBeEnabled();
    await expect(send).toBeEnabled();
    await expect(command).toBeEnabled();

    await page.evaluate(() => (window as any).__serial.pushData('p1', 'banner line\n'));
    await expect.poll(() => outputLines(page)).toEqual(['[Connected]', 'banner line\n']);
    await page.evaluate(() => (window as any).__serial.pushData('p1', 'temp=21\n'));
    await expect.poll(() => outputLines(page)).toEqual(['[Connected]', 'banner line\n', 'temp=21\n']);

    await command.fill('   ');
    await send.click();
    expect((await snapshot(page)).sent).toEqual({});
    await expect(command).toHaveValue('   ');
    await expect.poll(() => outputLines(page)).toEqual(['[Connected]', 'banner line\n', 'temp=21\n']);

    await command.fill('status');
    await send.click();
    await expect(command).toHaveValue('');
    await expect.poll(async () => (await snapshot(page)).sent.p1).toBe('status\n');
    await expect.poll(() => outputLines(page)).toEqual(['[Connected]', 'banner line\n', 'temp=21\n', '> status']);

    await chooseSelect(page, endingSelect, lineEndingLabel('label-cr-r'));
    await command.fill('one');
    await command.press('Enter');
    await expect.poll(async () => (await snapshot(page)).sent.p1).toBe('status\none\r');
    await expect(command).toHaveValue('');
    await expect.poll(() => outputLines(page)).toEqual(['[Connected]', 'banner line\n', 'temp=21\n', '> status', '> one']);

    await chooseSelect(page, endingSelect, lineEndingLabel('label-crlf-r-n'));
    await command.fill('two');
    await send.click();
    await expect.poll(async () => (await snapshot(page)).sent.p1).toBe('status\none\rtwo\r\n');
    await expect.poll(() => outputLines(page)).toEqual(['[Connected]', 'banner line\n', 'temp=21\n', '> status', '> one', '> two']);

    await disconnect.click();
    await expect.poll(async () => (await snapshot(page)).closes).toEqual(['p1']);
    await expect.poll(() => outputLines(page)).toEqual([
      '[Connected]',
      'banner line\n',
      'temp=21\n',
      '> status',
      '> one',
      '> two',
      '[Disconnecting...]',
      '[Disconnected]',
    ]);
    await expect(connect).toBeEnabled();
    await expect(disconnect).toBeDisabled();
    await expect(send).toBeDisabled();
    await expect(command).toBeDisabled();

    const bauds = [19200, 38400, 57600, 115200] as const;
    for (const [index, baud] of bauds.entries()) {
      await chooseSelect(page, baudSelect, t[`label-${baud}`]);
      await connect.click();
      await expect.poll(async () => (await snapshot(page)).opens).toEqual([
        { id: 'p1', baudRate: 9600 },
        ...bauds.slice(0, index + 1).map((rate) => ({ id: 'p1', baudRate: rate })),
      ]);
      await expect(disconnect).toBeEnabled();
      await expect(connect).toBeDisabled();
      if (index < bauds.length - 1) {
        await disconnect.click();
        await expect.poll(async () => (await snapshot(page)).closes).toEqual(['p1', ...bauds.slice(0, index + 1).map(() => 'p1')]);
        await expect(connect).toBeEnabled();
      }
    }

    expect((await snapshot(page)).closes).toEqual(['p1', 'p1', 'p1', 'p1']);
    await expect(page.locator('.terminal-line').last()).toHaveText('[Connected]');
    await page.locator('.vk-rail a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(async () => (await snapshot(page)).closes).toEqual(['p1', 'p1', 'p1', 'p1', 'p1']);
  });

  test('handles requested ports, reconnects after a read error and reports teardown errors', async ({ page }) => {
    await installSerialFake(page);
    await page.goto('/serial-console');
    await expect.poll(async () => (await snapshot(page)).getPortsCalls).toBe(1);

    const connect = page.getByRole('button', { name: t['tag-connect'], exact: true });
    const disconnect = page.getByRole('button', { name: t['tag-disconnect'], exact: true });
    const send = page.getByRole('button', { name: t['tag-send'], exact: true });
    const command = page.getByPlaceholder(t['placeholder-type-a-command'], { exact: true });

    await page.evaluate(() => (window as any).__serial.setRequestError('No port selected'));
    await connect.click();
    await expect.poll(() => outputLines(page)).toEqual(['[Connect error] Error: No port selected']);
    expect(await snapshot(page)).toMatchObject({
      requestPortCalls: 1,
      opens: [],
      closes: [],
    });
    await expect(connect).toBeEnabled();

    await page.evaluate(() => (window as any).__serial.setRequestError(null));
    await connect.click();
    await expect.poll(async () => (await snapshot(page)).opens).toEqual([{ id: 'p2', baudRate: 9600 }]);
    await expect.poll(() => outputLines(page)).toEqual(['[Connect error] Error: No port selected', '[Connected]']);
    expect((await snapshot(page)).requestPortCalls).toBe(2);
    await expect(disconnect).toBeEnabled();
    await expect(command).toBeEnabled();

    await page.evaluate(() => (window as any).__serial.pushData('p2', 'hello\n'));
    await expect.poll(() => outputLines(page)).toEqual(['[Connect error] Error: No port selected', '[Connected]', 'hello\n']);

    await page.evaluate(() => (window as any).__serial.failRead('p2', 'read failed'));
    await expect
      .poll(() => outputLines(page), { timeout: 10_000 })
      .toEqual([
        '[Connect error] Error: No port selected',
        '[Connected]',
        'hello\n',
        '[Read error] Error: read failed',
        '[Reconnecting... attempt 1]',
        '[Connected]',
      ]);
    expect((await snapshot(page)).opens).toEqual([
      { id: 'p2', baudRate: 9600 },
      { id: 'p2', baudRate: 9600 },
    ]);

    await command.fill('after reconnect');
    await send.click();
    await expect.poll(async () => (await snapshot(page)).sent.p2).toBe('after reconnect\n');
    await expect.poll(() => outputLines(page)).toEqual([
      '[Connect error] Error: No port selected',
      '[Connected]',
      'hello\n',
      '[Read error] Error: read failed',
      '[Reconnecting... attempt 1]',
      '[Connected]',
      '> after reconnect',
    ]);

    await page.evaluate(() => (window as any).__serial.setFailClose('p2', 1));
    await disconnect.click();
    await expect.poll(async () => (await snapshot(page)).closes).toEqual(['p2']);
    await expect.poll(() => outputLines(page)).toEqual([
      '[Connect error] Error: No port selected',
      '[Connected]',
      'hello\n',
      '[Read error] Error: read failed',
      '[Reconnecting... attempt 1]',
      '[Connected]',
      '> after reconnect',
      '[Disconnecting...]',
      '[Teardown error] Error: close failed for p2',
    ]);
    await expect(connect).toBeEnabled();
    await expect(disconnect).toBeDisabled();
    await expect(send).toBeDisabled();

    await connect.click();
    await expect.poll(async () => (await snapshot(page)).opens).toHaveLength(3);
    await expect(disconnect).toBeEnabled();
    await expect(page.locator('.terminal-line').last()).toHaveText('[Connected]');
    expect((await snapshot(page)).requestPortCalls).toBe(3);

    await disconnect.click();
    await expect.poll(async () => (await snapshot(page)).closes).toEqual(['p2', 'p2']);
    await expect.poll(async () => (await outputLines(page)).slice(-2)).toEqual(['[Disconnecting...]', '[Disconnected]']);
    await expect(connect).toBeEnabled();
    await expect(disconnect).toBeDisabled();
  });

  test('reports open errors and gives up after three reconnect attempts', async ({ page }) => {
    await installSerialFake(page);
    await page.goto('/serial-console');
    await expect.poll(async () => (await snapshot(page)).getPortsCalls).toBe(1);

    const card = page.locator('.n-card').filter({ has: page.locator('.n-card-header__main').getByText(t['title-serial-terminal'], { exact: true }) });
    const portSelect = card.locator('.n-select .n-base-selection').nth(2);
    await portSelect.click();
    const menu = page.locator('.n-base-select-menu:visible');
    await menu.locator('.n-base-select-option:visible').getByText('Port 1 (4660)', { exact: true }).click();
    await expect(menu).toBeHidden();

    await page.evaluate(() => (window as any).__serial.setFailOpen('p1', 10));
    const connect = page.getByRole('button', { name: t['tag-connect'], exact: true });
    const disconnect = page.getByRole('button', { name: t['tag-disconnect'], exact: true });
    await connect.click();
    await expect
      .poll(() => outputLines(page), { timeout: 15_000 })
      .toEqual([
        '[Open error] Error: open failed for p1',
        '[Reconnecting... attempt 1]',
        '[Open error] Error: open failed for p1',
        '[Reconnecting... attempt 2]',
        '[Open error] Error: open failed for p1',
        '[Reconnecting... attempt 3]',
        '[Open error] Error: open failed for p1',
        '[Reconnect failed]',
      ]);
    expect((await snapshot(page)).opens).toEqual([
      { id: 'p1', baudRate: 9600 },
      { id: 'p1', baudRate: 9600 },
      { id: 'p1', baudRate: 9600 },
      { id: 'p1', baudRate: 9600 },
    ]);
    await expect(connect).toBeEnabled();
    await expect(disconnect).toBeDisabled();
  });
});