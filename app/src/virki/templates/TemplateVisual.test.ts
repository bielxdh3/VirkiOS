// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import pt from '../../../locales/pt.yml';
import type { VkInput } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { resetToasts } from '../kit/toasts';
import { deferred, fakeConfig, fakeMessages } from './fake-tool';
import cropSource from './parts/CropBox.vue?raw';
import DropZone from './parts/DropZone.vue';
import EngineLoader from './parts/EngineLoader.vue';
import OptionsForm from './parts/OptionsForm.vue';
import { setup } from './parts/test-utils';
import TemplateVisual from './TemplateVisual.vue';

const i18n = () => createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...fakeMessages.tools } } } } as never);
const run = vi.fn<(i: VkInput) => Promise<VkItemResult>>(async (i) => ({ id: i.id, status: 'ok', name: 'foto-cortada.png', blob: new Blob(['x']) }));
let w: ReturnType<typeof mountIt>;

function mountIt(extra = {}) {
  return mount(TemplateVisual, { props: { config: fakeConfig({ template: 'visual', run, visual: { crop: true }, ...extra }) }, attachTo: document.body, global: { plugins: [i18n()] } });
}
async function load() {
  w.findComponent(DropZone).vm.$emit('files', [new File([new Uint8Array(10)], 'foto.png', { type: 'image/png' })]);
  await flushPromises();
}
const crop = () => w.get('[data-test="crop"]');
const val = () => JSON.parse(crop().attributes('data-rect') ?? '{}') as { x: number; y: number; w: number; h: number };

beforeEach(() => {
  setup();
  resetToasts();
  run.mockClear();
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
});
afterEach(() => {
  w?.unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('TemplateVisual', () => {
  it('shows the big preview with the crop box after loading an image', async () => {
    w = mountIt();
    await load();
    expect(w.find('[data-test="before"] img').exists()).toBe(true);
    expect(val()).toEqual({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  });

  it('arrow keys move the crop box and Shift+arrows resize it, always inside the image', async () => {
    w = mountIt();
    await load();
    await crop().trigger('keydown', { key: 'ArrowRight' });
    expect(val().x).toBeCloseTo(0.11);
    await crop().trigger('keydown', { key: 'ArrowRight', shiftKey: true });
    expect(val().w).toBeCloseTo(0.81);
    for (let i = 0; i < 40; i++) {
      await crop().trigger('keydown', { key: 'ArrowLeft', ctrlKey: false });
    }
    expect(val().x).toBe(0);
    await crop().trigger('keydown', { key: 'ArrowLeft', shiftKey: true });
    expect(val().w).toBeCloseTo(0.8, 1);
    expect(crop().attributes('aria-label')).toContain('%');
  });

  it('several key presses in the same tick all count', async () => {
    w = mountIt();
    await load();
    const el = crop().element;
    for (let i = 0; i < 3; i++) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    }
    await flushPromises();
    expect(val().x).toBeCloseTo(0.13);
  });

  it('sends the crop rectangle to the tool and then offers before/after', async () => {
    w = mountIt();
    await load();
    await crop().trigger('keydown', { key: 'ArrowDown' });
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    expect(run.mock.calls[0][0].crop?.y).toBeCloseTo(0.11);
    expect(w.find('[data-test="after"] img').exists()).toBe(true);
    await w.findAll('[data-test="compare"] [role="radio"]')[0].trigger('click');
    expect(w.find('[data-test="before"]').exists()).toBe(true);
  });

  it('moving the crop after the result makes it out of date', async () => {
    w = mountIt();
    await load();
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
    await w.findAll('[data-test="compare"] [role="radio"]')[0].trigger('click');
    await crop().trigger('keydown', { key: 'ArrowRight' });
    expect(w.find('[data-test="rerun"]').exists()).toBe(true);
  });

  it('a tool without crop shows no crop box', async () => {
    w = mountIt({ visual: {} });
    await load();
    expect(w.find('[data-test="crop"]').exists()).toBe(false);
  });

  it('an image that cannot be read is explained', async () => {
    w = mountIt();
    await load();
    await w.get('[data-test="before"] img').trigger('error');
    expect(w.text()).toContain('O que aconteceu');
  });

  it('an image that cannot be read leaves no broken picture or options on screen, until another file is given', async () => {
    w = mountIt();
    await load();
    await w.get('[data-test="before"] img').trigger('error');
    expect(w.find('img').exists()).toBe(false);
    expect(w.find('[data-test="crop"]').exists()).toBe(false);
    expect(w.find('.vk-visual').exists()).toBe(false);
    await load();
    expect(w.find('[data-test="before"] img').exists()).toBe(true);
  });

  it('the crop box has handles with a 44px hit area and the dim is clipped to the picture', async () => {
    expect(cropSource).toContain('inset: -15px');
    expect(cropSource).toMatch(/.vk-dim {[^}]*overflow: hidden/);
    w = mountIt();
    await load();
    expect(w.find('.vk-dim').exists()).toBe(true);
  });
});

const colorOptions = [{ kind: 'color' as const, key: 'cor', default: '#000000' }, { kind: 'segmented' as const, key: 'nivel', values: ['leve', 'forte'], default: 'leve' }];
const colorMessages = { tools: { fake: { ...fakeMessages.tools.fake, options: { ...fakeMessages.tools.fake.options, cor: { label: 'Cor' } } } } };

/** Gives the element the natural size jsdom never measures, then fires the event that announces it. */
async function measure(selector: 'img' | 'video', width: number, height: number) {
  const el = w.get(`[data-test="before"] ${selector}`);
  const [wk, hk] = selector === 'img' ? ['naturalWidth', 'naturalHeight'] : ['videoWidth', 'videoHeight'];
  Object.defineProperty(el.element, wk, { configurable: true, value: width });
  Object.defineProperty(el.element, hk, { configurable: true, value: height });
  await el.trigger(selector === 'img' ? 'load' : 'loadedmetadata');
}
function mockCanvas(pixel: number[]) {
  const drawImage = vi.fn<(...args: unknown[]) => void>();
  const context = { drawImage, getImageData: () => ({ data: new Uint8ClampedArray(pixel) }), imageSmoothingEnabled: true };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  return drawImage;
}
const lastOptions = () => (run.mock.calls.at(-1) as unknown as [VkInput, Record<string, unknown>])[1];
const picker = () => w.get('[data-test="pick"]');
async function mountPick(extra = {}) {
  w = mount(TemplateVisual, {
    props: { config: fakeConfig({ template: 'visual', run, visual: { pick: 'cor' }, options: colorOptions, ...extra }) },
    attachTo: document.body,
    global: { plugins: [createI18n({ legacy: false, locale: 'pt', messages: { pt: { ...pt, tools: { ...(pt as { tools: object }).tools, ...colorMessages.tools } } } } as never)] },
  });
  await load();
  await measure('img', 200, 100);
}
const apply = async () => {
  await w.get('[data-test="run"]').trigger('click');
  await flushPromises();
};

describe('TemplateVisual eyedropper', () => {
  it('a click on the original writes the colour of that pixel into the option', async () => {
    const drawImage = mockCanvas([255, 0, 0, 255]);
    await mountPick();
    vi.spyOn(w.get('[data-test="before"] img').element, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 100, height: 50 } as DOMRect);
    // `detail: 1` is what a real pointer click carries; Vue Test Utils cannot set it.
    picker().element.dispatchEvent(new MouseEvent('click', { clientX: 35, clientY: 30, detail: 1, bubbles: true }));
    await flushPromises();
    expect(drawImage.mock.calls[0].slice(1, 3)).toEqual([50, 20]);
    await apply();
    expect(lastOptions().cor).toBe('#ff0000');
    expect(w.text()).toContain('#ff0000');
  });

  it('is named for assistive tech, and Enter takes the colour of the centre', async () => {
    const drawImage = mockCanvas([0, 128, 255, 255]);
    await mountPick();
    expect(picker().attributes('aria-label')).toBe('Conta-gotas: clique num ponto da imagem para pegar a cor. Com o teclado, Enter pega a cor do centro.');
    expect(picker().element.tagName).toBe('BUTTON');
    await picker().trigger('keydown', { key: 'Enter' });
    expect(drawImage.mock.calls[0].slice(1, 3)).toEqual([100, 50]);
    await apply();
    expect(lastOptions().cor).toBe('#0080ff');
  });

  it('a transparent point is explained and keeps the colour that was there', async () => {
    mockCanvas([0, 0, 0, 0]);
    await mountPick();
    await picker().trigger('keydown', { key: 'Enter' });
    expect(w.text()).toContain('transparente');
    await apply();
    expect(lastOptions().cor).toBe('#000000');
  });

  it('the eyedropper message goes away once the user moves on', async () => {
    mockCanvas([0, 0, 0, 0]);
    await mountPick();
    await picker().trigger('keydown', { key: 'Enter' });
    await w.findAll('[role="radiogroup"][aria-label="Nível"] [role="radio"]')[1].trigger('click');
    expect(w.text()).not.toContain('transparente');
    await picker().trigger('keydown', { key: 'Enter' });
    await apply();
    expect(w.text()).not.toContain('transparente');
  });

  it('a picture whose colours cannot be read is explained', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await mountPick();
    await picker().trigger('keydown', { key: 'Enter' });
    expect(w.text()).toContain('O que aconteceu');
  });

  it('screen readers hear the instruction once', async () => {
    await mountPick();
    expect(picker().attributes('aria-label')).toContain('Enter pega a cor do centro');
    expect(picker().attributes('aria-describedby')).toBeUndefined();
  });

  it('a colour chosen in the field replaces the "picked colour" note', async () => {
    mockCanvas([255, 0, 0, 255]);
    await mountPick();
    await picker().trigger('keydown', { key: 'Enter' });
    expect(w.find('.vk-swatch').exists()).toBe(true);
    w.findComponent(OptionsForm).vm.$emit('update:modelValue', { cor: '#0000ff', nivel: 'leve' });
    await flushPromises();
    expect(w.find('.vk-swatch').exists()).toBe(false);
    expect(w.text()).not.toContain('Cor escolhida');
  });

  it('a tool without pick has no eyedropper', async () => {
    w = mountIt({ visual: {} });
    await load();
    expect(w.find('[data-test="pick"]').exists()).toBe(false);
  });

  it('the tool receives the natural size of the picture', async () => {
    w = mountIt();
    await load();
    await measure('img', 640, 480);
    await apply();
    expect(run.mock.calls[0][0].size).toEqual({ w: 640, h: 480 });
  });
});

describe('TemplateVisual with video', () => {
  const video = () => w.get('[data-test="before"] video');

  async function mountVideo() {
    w = mountIt({ visual: { crop: true, media: 'video' } });
    w.findComponent(DropZone).vm.$emit('files', [new File([new Uint8Array(10)], 'filme.mp4', { type: 'video/mp4' })]);
    await flushPromises();
  }

  it('shows the original as a video with controls, no autoplay, and the crop box on top', async () => {
    await mountVideo();
    expect(video().attributes('controls')).toBeDefined();
    expect(video().attributes('autoplay')).toBeUndefined();
    expect(w.find('[data-test="before"] img').exists()).toBe(false);
    expect(w.find('[data-test="before"] [data-test="crop"]').exists()).toBe(true);
  });

  it('waits for the video size and hands it to the tool', async () => {
    await mountVideo();
    expect(w.get('[data-test="run"]').attributes('disabled')).toBeDefined();
    await measure('video', 1280, 720);
    await apply();
    expect(run.mock.calls[0][0].size).toEqual({ w: 1280, h: 720 });
  });

  it('a video result is played, an image result is shown as an image', async () => {
    await mountVideo();
    await measure('video', 1280, 720);
    run.mockResolvedValueOnce({ id: 'visual', status: 'ok', name: 'corte.mp4', blob: new Blob(['x'], { type: 'video/mp4' }) });
    await apply();
    expect(w.find('[data-test="after"] video').exists()).toBe(true);
    run.mockResolvedValueOnce({ id: 'visual', status: 'ok', name: 'quadro.gif', blob: new Blob(['x'], { type: 'image/gif' }) });
    await w.findAll('[data-test="compare"] [role="radio"]')[0].trigger('click');
    await crop().trigger('keydown', { key: 'ArrowRight' });
    await w.get('[data-test="rerun"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="after"] img').exists()).toBe(true);
    expect(w.find('[data-test="after"] video').exists()).toBe(false);
  });

  it('a result the browser cannot play is explained, until another result replaces it', async () => {
    await mountVideo();
    await measure('video', 1280, 720);
    run.mockResolvedValueOnce({ id: 'visual', status: 'ok', name: 'corte.avi', blob: new Blob(['x'], { type: 'video/x-msvideo' }) });
    await apply();
    expect(w.text()).not.toContain('O que aconteceu');
    await w.get('[data-test="after"] video').trigger('error');
    expect(w.text()).toContain('O que aconteceu');
    expect(w.text()).toContain('não consegue tocar o resultado');
    expect(w.get('[data-test="download-one"]').attributes('disabled')).toBeUndefined();
    run.mockResolvedValueOnce({ id: 'visual', status: 'ok', name: 'corte.mp4', blob: new Blob(['x'], { type: 'video/mp4' }) });
    await w.findAll('[data-test="compare"] [role="radio"]')[0].trigger('click');
    await crop().trigger('keydown', { key: 'ArrowRight' });
    await w.get('[data-test="rerun"]').trigger('click');
    await flushPromises();
    expect(w.text()).not.toContain('O que aconteceu');
  });

  it('a file with sound only keeps its player, with no crop box or crop hint', async () => {
    await mountVideo();
    await measure('video', 0, 0);
    expect(w.find('[data-test="before"] video').exists()).toBe(true);
    expect(w.find('[data-test="crop"]').exists()).toBe(false);
    expect(w.find('#vk-crop-hint').exists()).toBe(false);
  });

  it('a video that cannot be opened is explained as a video', async () => {
    await mountVideo();
    await video().trigger('error');
    expect(w.text()).toContain('vídeo');
    expect(w.text()).toContain('O que aconteceu');
  });
});

describe('TemplateVisual live preview', () => {
  const tick = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await flushPromises();
  };
  const choose = (index: number) => w.findAll('[role="radiogroup"][aria-label="Nível"] [role="radio"]')[index].trigger('click');

  async function mountLive(extra = {}) {
    vi.useFakeTimers();
    w = mountIt({ live: true, ...extra });
    await load();
    await measure('img', 200, 100);
    await tick(300);
  }
  afterEach(() => vi.useRealTimers());

  it('runs by itself once the file is open, and once, 250 ms after the last option change', async () => {
    await mountLive();
    expect(run).toHaveBeenCalledTimes(1);
    run.mockClear();
    await choose(1);
    await tick(100);
    await choose(0);
    await choose(1);
    await tick(249);
    expect(run).not.toHaveBeenCalled();
    await tick(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(lastOptions().nivel).toBe('forte');
  });

  it('while the preview is behind, the download is off and there is nothing to press to update', async () => {
    await mountLive();
    await choose(1);
    expect(w.get('[data-test="download-one"]').attributes('disabled')).toBeDefined();
    expect(w.find('[data-test="rerun"]').exists()).toBe(false);
    await tick(250);
    expect(w.get('[data-test="download-one"]').attributes('disabled')).toBeUndefined();
  });

  it('a change during a slow run replaces it with a run of the newest options', async () => {
    const slow = deferred<VkItemResult>();
    run.mockImplementationOnce(() => slow.promise);
    await mountLive();
    await choose(1);
    await tick(250);
    expect(run).toHaveBeenCalledTimes(2);
    expect(lastOptions().nivel).toBe('forte');
    slow.resolve({ id: 'visual', status: 'error', error: { code: 'quebrado' } });
    await flushPromises();
    expect(w.text()).not.toContain('O que aconteceu');
  });

  it('cancel stops the pending update and offers to run again', async () => {
    await mountLive();
    run.mockClear();
    await choose(1);
    await w.get('[data-test="cancel"]').trigger('click');
    await tick(1000);
    expect(run).not.toHaveBeenCalled();
    expect(w.find('[data-test="rerun"]').exists()).toBe(true);
  });

  it('moving the crop updates the result without taking the crop box away', async () => {
    await mountLive();
    run.mockClear();
    expect(w.find('[data-test="crop"]').exists()).toBe(true);
    await crop().trigger('keydown', { key: 'ArrowRight' });
    await tick(250);
    expect(run).toHaveBeenCalledTimes(1);
    expect(w.find('[data-test="crop"]').exists()).toBe(true);
  });

  it('changing an option shows the new result', async () => {
    await mountLive();
    await choose(1);
    await tick(250);
    expect(w.find('[data-test="after"]').exists()).toBe(true);
  });

  it('a tool with neither crop nor eyedropper shows its first result', async () => {
    await mountLive({ visual: {} });
    expect(run).toHaveBeenCalledTimes(1);
    expect(w.find('[data-test="after"]').exists()).toBe(true);
  });

  it('after a keyboard pick the focus follows the view to "Depois"', async () => {
    mockCanvas([255, 0, 0, 255]);
    vi.useFakeTimers();
    await mountPick({ live: true });
    await tick(300);
    (picker().element as HTMLElement).focus();
    await picker().trigger('keydown', { key: 'Enter' });
    await tick(250);
    expect(w.find('[data-test="after"]').exists()).toBe(true);
    expect(document.activeElement).toBe(w.findAll('[data-test="compare"] [role="radio"]')[1].element);
  });

  it('a result does not take the focus from outside the original', async () => {
    await mountLive({ visual: {} });
    const option = w.findAll('[role="radiogroup"][aria-label="Nível"] [role="radio"]')[1].element as HTMLElement;
    option.focus();
    await choose(1);
    await tick(250);
    expect(document.activeElement).toBe(option);
  });

  it('keeps room for before/after from the start, so the first result does not push the picture down', async () => {
    vi.useFakeTimers();
    w = mountIt({ live: true });
    await load();
    const row = () => w.get('[data-test="compare"]');
    expect(row().classes()).toContain('vk-compare-waiting');
    await measure('img', 200, 100);
    await tick(300);
    expect(row().classes()).not.toContain('vk-compare-waiting');
  });

  it('without live nothing runs by itself', async () => {
    vi.useFakeTimers();
    w = mountIt();
    await load();
    await measure('img', 200, 100);
    await choose(1);
    await tick(1000);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('TemplateVisual with an engine', () => {
  const loader = () => w.findComponent(EngineLoader);
  const press = async () => {
    await w.get('[data-test="run"]').trigger('click');
    await flushPromises();
  };

  async function mountEngine() {
    // The download never ends: each test decides what the loader reports.
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    w = mountIt({ engine: 'ffmpeg' });
    await load();
    await measure('img', 200, 100);
  }

  it('shows the engine download first and runs the tool only when it is ready', async () => {
    await mountEngine();
    expect(loader().exists()).toBe(false);
    await press();
    expect(loader().props('engine')).toBe('ffmpeg');
    expect(run).not.toHaveBeenCalled();
    loader().vm.$emit('ready');
    await flushPromises();
    expect(run).toHaveBeenCalledTimes(1);
    expect(loader().exists()).toBe(false);
  });

  it('cancelling the download closes it without running', async () => {
    await mountEngine();
    await press();
    loader().vm.$emit('cancel');
    await flushPromises();
    expect(loader().exists()).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('a new file drops the pending download, so nothing runs by surprise', async () => {
    await mountEngine();
    await press();
    await load();
    expect(loader().exists()).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('a tool without an engine runs at once', async () => {
    w = mountIt();
    await load();
    await press();
    expect(loader().exists()).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('TemplateVisual when another file is opened', () => {
  it('stops the run of the previous file and never shows its late result', async () => {
    const slow = deferred<VkItemResult>();
    let signal: AbortSignal | undefined;
    run.mockImplementationOnce(((_: VkInput, __: unknown, ctx: { signal: AbortSignal }) => {
      signal = ctx.signal;
      return slow.promise;
    }) as never);
    w = mountIt();
    await load();
    await apply();
    await load();
    expect(signal?.aborted).toBe(true);
    expect(w.find('[data-test="cancel"]').exists()).toBe(false);
    slow.resolve({ id: 'visual', status: 'ok', name: 'a.png', blob: new Blob(['x']) });
    await flushPromises();
    expect(w.find('[data-test="after"]').exists()).toBe(false);
    expect(w.find('[data-test="download-one"]').exists()).toBe(false);
  });

  it('takes the error of the previous file off the screen', async () => {
    run.mockResolvedValueOnce({ id: 'visual', status: 'error', error: { code: 'quebrado' } });
    w = mountIt();
    await load();
    await apply();
    expect(w.text()).toContain('O que aconteceu');
    await load();
    expect(w.text()).not.toContain('O que aconteceu');
  });
});

describe('TemplateVisual progress', () => {
  it('shows how far a long run is, in steps of 10%', async () => {
    let report: (f: number) => void = () => {};
    run.mockImplementationOnce(((_: VkInput, __: unknown, ctx: { progress: (f: number) => void }) => {
      report = ctx.progress;
      return deferred<VkItemResult>().promise;
    }) as never);
    w = mountIt();
    await load();
    await apply();
    const status = () => w.get('[role="status"]').text();
    expect(status()).not.toContain('%');
    report(0.47);
    await flushPromises();
    expect(status()).toContain('40%');
    // ffmpeg can overshoot when it guesses the length of a video wrong.
    report(3.2);
    await flushPromises();
    expect(status()).toContain('100%');
  });
});

describe('TemplateVisual eyedropper and its checkbox', () => {
  it('picking a colour unticks the option that would ignore it', async () => {
    mockCanvas([255, 0, 0, 255]);
    await mountPick({ visual: { pick: 'cor', pickUnticks: 'semCor' } });
    w.findComponent(OptionsForm).vm.$emit('update:modelValue', { cor: '#000000', nivel: 'leve', semCor: true });
    await flushPromises();
    await picker().trigger('keydown', { key: 'Enter' });
    await apply();
    expect(lastOptions()).toMatchObject({ cor: '#ff0000', semCor: false });
  });
});

describe('TemplateVisual with an engine and a file without picture', () => {
  it('explains it at once, without downloading the engine', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    w = mountIt({ engine: 'ffmpeg', visual: { crop: true, media: 'video' } });
    w.findComponent(DropZone).vm.$emit('files', [new File([new Uint8Array(10)], 'som.mp4', { type: 'video/mp4' })]);
    await flushPromises();
    await measure('video', 0, 0);
    await apply();
    expect(w.findComponent(EngineLoader).exists()).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
