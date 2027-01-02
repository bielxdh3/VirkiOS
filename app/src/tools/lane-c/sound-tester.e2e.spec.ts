import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8')).tools as Record<string, any>;
const texts = (tool: string) => en[tool].texts;

async function installAudioFake(page: Page) {
  await page.addInitScript(() => {
    const state = {
      contextsCreated: 0,
      contextsClosed: 0,
      moduleCalls: [] as string[],
      worklets: [] as string[],
      panners: [] as number[],
      params: [] as { name: string; value: number; time: number }[],
      connections: [] as { from: string; to: string }[],
      disconnects: [] as string[],
    };
    class FakeAudioWorkletNode {
      label: string;
      parameters = {
        get: (name: string) => {
          if (name !== 'frequency') {
            return undefined;
          }
          return {
            setValueAtTime: (value: number, time: number) => {
              state.params.push({ name, value, time });
            },
          };
        },
      };

      constructor(_ctx: any, name: string) {
        this.label = name;
        state.worklets.push(name);
      }

      connect(destination: any) {
        state.connections.push({ from: this.label, to: destination.label ?? 'unknown' });
        return destination;
      }

      disconnect() {
        state.disconnects.push(this.label);
      }
    }
    class FakeStereoPannerNode {
      label: string;
      pan: number;

      constructor(_ctx: any, options?: { pan?: number }) {
        this.pan = options?.pan ?? 0;
        this.label = `panner:${this.pan}`;
        state.panners.push(this.pan);
      }

      connect(destination: any) {
        state.connections.push({ from: this.label, to: destination.label ?? 'unknown' });
        return destination;
      }

      disconnect() {
        state.disconnects.push(this.label);
      }
    }
    class FakeAudioContext {
      currentTime = 1.25;
      destination = { label: 'destination' };
      audioWorklet = {
        addModule: async (url: string) => {
          state.moduleCalls.push(url);
        },
      };

      constructor() {
        state.contextsCreated++;
      }

      async close() {
        state.contextsClosed++;
      }
    }
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeAudioContext });
    Object.defineProperty(window, 'AudioWorkletNode', { configurable: true, value: FakeAudioWorkletNode });
    Object.defineProperty(window, 'StereoPannerNode', { configurable: true, value: FakeStereoPannerNode });
    (window as any).__audio = {
      snapshot: () => JSON.parse(JSON.stringify(state)),
    };
  });
}

async function snapshot(page: Page) {
  return page.evaluate(() => (window as any).__audio.snapshot());
}

function card(page: Page, title: string) {
  return page
    .locator('.n-card')
    .filter({ has: page.locator('.n-card-header__main').getByText(title, { exact: true }) });
}

function button(scope: Page | Locator, name: string) {
  return scope.getByRole('button', { name, exact: true });
}

async function setNumberInput(input: Locator, value: string) {
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
}

test.describe('sound-tester', () => {
  const t = texts('sound-tester');

  test('plays every tone, sweep, noise, channel, bass, treble and custom frequency and stops every card', async ({ page }) => {
    await installAudioFake(page);
    await page.goto('/sound-tester');
    await expect(page.locator('.n-card-header__main')).toHaveText([
      t['title-general'],
      t['title-channel-tests'],
      t['title-bass-tests'],
      t['title-treble-tests'],
      t['title-custom-frequency'],
    ]);
    expect(await snapshot(page)).toEqual({
      contextsCreated: 0,
      contextsClosed: 0,
      moduleCalls: [],
      worklets: [],
      panners: [],
      params: [],
      connections: [],
      disconnects: [],
    });

    const general = card(page, t['title-general']);
    const channel = card(page, t['title-channel-tests']);
    const bass = card(page, t['title-bass-tests']);
    const treble = card(page, t['title-treble-tests']);
    const custom = card(page, t['title-custom-frequency']);
    const modules = [
      '/audio-worklets/tone-processor.js',
      '/audio-worklets/sweep-processor.js',
      '/audio-worklets/white-noise-processor.js',
      '/audio-worklets/pink-noise-processor.js',
    ];

    await button(general, t['tag-440hz-la']).click();
    await expect.poll(async () => (await snapshot(page)).worklets).toEqual(['tone-processor']);
    expect(await snapshot(page)).toEqual({
      contextsCreated: 1,
      contextsClosed: 0,
      moduleCalls: modules,
      worklets: ['tone-processor'],
      panners: [0],
      params: [{ name: 'frequency', value: 440, time: 1.25 }],
      connections: [
        { from: 'tone-processor', to: 'panner:0' },
        { from: 'panner:0', to: 'destination' },
      ],
      disconnects: [],
    });

    await button(general, t['tag-sweep']).click();
    await expect.poll(async () => (await snapshot(page)).worklets).toEqual(['tone-processor', 'sweep-processor']);
    let state = await snapshot(page);
    expect(state.disconnects).toEqual(['panner:0', 'tone-processor']);
    expect(state.connections.slice(-1)).toEqual([{ from: 'sweep-processor', to: 'destination' }]);
    expect(state.contextsCreated).toBe(1);
    expect(state.moduleCalls).toEqual(modules);

    await button(general, t['tag-white-noise']).click();
    await expect.poll(async () => (await snapshot(page)).worklets).toEqual(['tone-processor', 'sweep-processor', 'white-noise-processor']);
    state = await snapshot(page);
    expect(state.disconnects.slice(-1)).toEqual(['sweep-processor']);
    expect(state.connections.slice(-1)).toEqual([{ from: 'white-noise-processor', to: 'destination' }]);

    await button(general, t['tag-pink-noise']).click();
    await expect.poll(async () => (await snapshot(page)).worklets).toEqual(['tone-processor', 'sweep-processor', 'white-noise-processor', 'pink-noise-processor']);
    state = await snapshot(page);
    expect(state.disconnects.slice(-1)).toEqual(['white-noise-processor']);
    expect(state.connections.slice(-1)).toEqual([{ from: 'pink-noise-processor', to: 'destination' }]);

    await button(general, t['tag-stop']).click();
    await expect.poll(async () => (await snapshot(page)).disconnects).toEqual(['panner:0', 'tone-processor', 'sweep-processor', 'white-noise-processor', 'pink-noise-processor']);
    await button(general, t['tag-stop']).click();
    expect((await snapshot(page)).disconnects).toHaveLength(5);

    await button(channel, t['tag-left']).click();
    await expect.poll(async () => (await snapshot(page)).panners).toEqual([0, -1]);
    state = await snapshot(page);
    expect(state.params.slice(-1)).toEqual([{ name: 'frequency', value: 440, time: 1.25 }]);
    expect(state.connections.slice(-2)).toEqual([
      { from: 'tone-processor', to: 'panner:-1' },
      { from: 'panner:-1', to: 'destination' },
    ]);

    await button(channel, t['tag-right']).click();
    await expect.poll(async () => (await snapshot(page)).panners).toEqual([0, -1, 1]);
    state = await snapshot(page);
    expect(state.params.slice(-1)).toEqual([{ name: 'frequency', value: 440, time: 1.25 }]);
    expect(state.disconnects.slice(-2)).toEqual(['panner:-1', 'tone-processor']);
    expect(state.connections.slice(-2)).toEqual([
      { from: 'tone-processor', to: 'panner:1' },
      { from: 'panner:1', to: 'destination' },
    ]);

    await button(channel, t['tag-stop']).click();
    await expect.poll(async () => (await snapshot(page)).disconnects.slice(-2)).toEqual(['panner:1', 'tone-processor']);

    for (const frequency of [20, 40, 60]) {
      await button(bass, `${frequency}Hz`).click();
      await expect.poll(async () => (await snapshot(page)).params.slice(-1)).toEqual([
        { name: 'frequency', value: frequency, time: 1.25 },
      ]);
      state = await snapshot(page);
      expect(state.connections.slice(-2)).toEqual([
        { from: 'tone-processor', to: 'panner:0' },
        { from: 'panner:0', to: 'destination' },
      ]);
    }
    await button(bass, t['tag-stop']).click();
    await expect.poll(async () => (await snapshot(page)).disconnects.slice(-2)).toEqual(['panner:0', 'tone-processor']);

    for (const [frequency, label] of [[8000, '8kHz'], [12000, '12kHz'], [16000, '16kHz']] as const) {
      await button(treble, label).click();
      await expect.poll(async () => (await snapshot(page)).params.slice(-1)).toEqual([
        { name: 'frequency', value: frequency, time: 1.25 },
      ]);
    }
    await button(treble, t['tag-stop']).click();
    await expect.poll(async () => (await snapshot(page)).disconnects.slice(-2)).toEqual(['panner:0', 'tone-processor']);

    const slider = custom.getByRole('slider');
    const number = custom.locator('.n-input-number input');
    await expect(slider).toHaveAttribute('aria-valuenow', '440');
    await expect(number).toHaveValue('440');

    await setNumberInput(number, '432');
    await expect(slider).toHaveAttribute('aria-valuenow', '432');
    await button(custom, t['tag-play-this-frequency']).click();
    await expect.poll(async () => (await snapshot(page)).params.slice(-1)).toEqual([
      { name: 'frequency', value: 432, time: 1.25 },
    ]);
    await button(custom, t['tag-stop']).click();
    await expect.poll(async () => (await snapshot(page)).disconnects.slice(-2)).toEqual(['panner:0', 'tone-processor']);

    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', '433');
    await expect(number).toHaveValue('433');
    await button(custom, t['tag-play-this-frequency']).click();
    await expect.poll(async () => (await snapshot(page)).params.slice(-1)).toEqual([
      { name: 'frequency', value: 433, time: 1.25 },
    ]);
    await button(custom, t['tag-stop']).click();
    await expect.poll(async () => (await snapshot(page)).disconnects.slice(-2)).toEqual(['panner:0', 'tone-processor']);

    await setNumberInput(number, '20');
    await expect(slider).toHaveAttribute('aria-valuenow', '20');
    await button(custom, t['tag-play-this-frequency']).click();
    await expect.poll(async () => (await snapshot(page)).params.slice(-1)).toEqual([
      { name: 'frequency', value: 20, time: 1.25 },
    ]);
    await button(custom, t['tag-stop']).click();
    await expect.poll(async () => (await snapshot(page)).disconnects.slice(-2)).toEqual(['panner:0', 'tone-processor']);

    await setNumberInput(number, '20000');
    await expect(slider).toHaveAttribute('aria-valuenow', '20000');
    await button(custom, t['tag-play-this-frequency']).click();
    await expect.poll(async () => (await snapshot(page)).params.slice(-1)).toEqual([
      { name: 'frequency', value: 20000, time: 1.25 },
    ]);
    await button(custom, t['tag-stop']).click();
    await expect.poll(async () => (await snapshot(page)).disconnects.slice(-2)).toEqual(['panner:0', 'tone-processor']);

    state = await snapshot(page);
    expect(state.contextsCreated).toBe(1);
    expect(state.contextsClosed).toBe(0);
    expect(state.moduleCalls).toEqual(modules);
    expect(state.worklets).toEqual([
      'tone-processor',
      'sweep-processor',
      'white-noise-processor',
      'pink-noise-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
      'tone-processor',
    ]);
    expect(state.params.map((param: { value: number }) => param.value)).toEqual([
      440, 440, 440, 20, 40, 60, 8000, 12000, 16000, 432, 433, 20, 20000,
    ]);
    expect(state.panners).toEqual([0, -1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(state.disconnects).toHaveLength(29);
    expect(state.connections).toHaveLength(29);
  });

  test('disconnects the active nodes and closes the audio context when leaving the page', async ({ page }) => {
    await installAudioFake(page);
    await page.goto('/sound-tester');
    const general = card(page, t['title-general']);
    await button(general, t['tag-440hz-la']).click();
    await expect.poll(async () => (await snapshot(page)).worklets).toEqual(['tone-processor']);
    expect(await snapshot(page)).toMatchObject({
      contextsCreated: 1,
      contextsClosed: 0,
      disconnects: [],
    });

    await page.locator('.vk-rail a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(async () => (await snapshot(page)).contextsClosed).toBe(1);
    const state = await snapshot(page);
    expect(state.contextsCreated).toBe(1);
    expect(state.disconnects).toEqual(['panner:0', 'tone-processor']);
  });
});