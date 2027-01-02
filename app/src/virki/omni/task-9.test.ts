// @vitest-environment jsdom
// Leva 2, Task 9 (video and GIF tools): what holds for the whole batch.
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import { subAppTools } from '@/external-tools';
import { tools } from '@/tools';
import { vkToolConfigs } from '../kit/define-vk-tool';
import * as ffmpegKit from '../kit/ffmpeg';
import { optionDefaults } from '../templates/option-defaults';
import { classify } from '../taxonomy';
import TemplateArquivos from '../templates/TemplateArquivos.vue';
import TemplateJuntar from '../templates/TemplateJuntar.vue';
import DropZone from '../templates/parts/DropZone.vue';
import OptionsForm from '../templates/parts/OptionsForm.vue';
import { setup } from '../templates/parts/test-utils';
import { OMNI_MIGRATED } from './migrated';
import { WASM_HEADER } from '../kit/test-wasm';

// The real runner, with an engine that cannot read the file it is given.
vi.mock('@ffmpeg/ffmpeg', () => ({
  FFmpeg: class {
    listeners: Record<string, (event: { message: string }) => void> = {};
    on(event: string, listener: (event: { message: string }) => void) {
      this.listeners[event] = listener;
    }

    off() {}
    load = async () => true;
    writeFile = async () => true;
    deleteFile = async () => true;
    terminate() {}
    exec = async () => {
      this.listeners.log?.({ message: 'x.mp4: Invalid data found when processing input' });
      return 1;
    };
  },
}));

const BATCH: Record<string, string> = {
  '/omni/converters/video-to-gif': 'video-to-gif',
  '/omni/video/add-audio': 'video-add-audio',
  '/omni/video/change-speed': 'video-speed',
  '/omni/video/compress': 'video-compress',
  '/omni/video/flip': 'video-flip',
  '/omni/gif/change-speed': 'gif-speed',
  '/omni/gif/images-to-gif': 'images-to-gif',
  '/omni/video/loop': 'video-loop',
  '/omni/video/merge-video': 'merge-video',
  '/omni/video/resize': 'video-resize',
  '/omni/video/rotate': 'video-rotate',
  '/omni/video/trim': 'video-trim',
};
const IDS = Object.values(BATCH);
const configOf = (id: string) => vkToolConfigs().find((c) => c.id === id)!;
const translator = (locale: 'pt' | 'en') => createI18n({ legacy: false, locale, messages: { pt, en } } as never).global as unknown as { t: (key: string) => string; te: (key: string) => boolean };

describe('Task 9 batch', () => {
  it('every old address was a sub-app entry and now maps to its tool', () => {
    for (const [old, id] of Object.entries(BATCH)) {
      expect(subAppTools.map((tool) => tool.path)).toContain(old);
      expect(OMNI_MIGRATED[old]).toBe(`/${id}`);
      expect(tools.map((tool) => tool.path)).toContain(`/${id}`);
      expect(tools.map((tool) => tool.path)).not.toContain(old);
    }
  });

  it.each(IDS)('%s is a video tool that announces the engine and lists the media errors', (id) => {
    const config = configOf(id);
    expect(config.category).toBe('Video');
    expect(classify({ path: `/${id}`, category: config.category }).category).toBe('midia');
    expect(config.engine).toBe(id === 'gif-speed' ? undefined : 'ffmpeg');
    expect(config.errors).toEqual(expect.arrayContaining(['media-engine', 'media-unreadable', 'media-failed']));
    expect(config.source.original).toMatch(/^https:\/\/github\.com\/iib0011\/omni-tools\/tree\/9244e02923d99cde143ddd5b8d761d9ed0997da4\/src\/pages\/tools\//);
  });

  it.each(['pt', 'en'] as const)('the media error texts of every tool resolve to the shared ones (%s)', (locale) => {
    const { t } = translator(locale);
    for (const id of IDS) {
      for (const [code, shared] of [['media-engine', 'engine'], ['media-unreadable', 'unreadable'], ['media-failed', 'failed']]) {
        for (const part of ['what', 'todo']) {
          const text = t(`tools.${id}.errors.${code}.${part}`);
          expect(text).toBe(t(`vkParts.media.${shared}.${part}`));
          expect(text).not.toMatch(/@:|vkParts|^tools\./);
        }
      }
    }
  });
});

// A bare switch says nothing: the kit's toggle keeps its label for screen readers only.
describe('on/off options', () => {
  beforeEach(() => setup());

  it.each([
    ['video-add-audio', 'Repetir o áudio até o fim do vídeo'],
    ['video-resize', 'Manter a proporção'],
  ])('%s shows "%s" next to its box', (id, label) => {
    const config = configOf(id);
    const i18n = createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never);
    const w = mount(OptionsForm, { props: { toolId: id, options: config.options, modelValue: optionDefaults(config) }, global: { plugins: [i18n] } });
    const seen = w.element.cloneNode(true) as HTMLElement;
    seen.querySelectorAll('.vk-sr').forEach((node) => node.remove());
    expect(seen.textContent).toContain(label);
    w.unmount();
  });
});

// The two GIF makers take something else than what they give back, and the kit's hint named the result.
describe('the empty screen asks for the right file', () => {
  beforeEach(() => setup());

  it.each([
    ['video-to-gif', TemplateArquivos, 'Adicione um vídeo para começar.'],
    ['images-to-gif', TemplateJuntar, 'Adicione as imagens para começar.'],
    ['gif-speed', TemplateArquivos, 'Adicione um GIF para começar.'],
  ])('%s', (id, template, hint) => {
    const i18n = createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never);
    const w = mount(template, { props: { config: configOf(id) }, global: { plugins: [i18n] } });
    expect(w.text()).toContain(hint);
    w.unmount();
  });
});

// At 375 px each half of a two-way switch holds about this many letters before the text runs over.
describe('two-way switches fit a phone', () => {
  it.each(['pt', 'en'] as const)('every label is short (%s)', (locale) => {
    const { t } = translator(locale);
    const labels = IDS.flatMap((id) => configOf(id).options.flatMap((option) =>
      option.kind === 'segmented' ? option.values.map((value) => t(`tools.${id}.options.${option.key}.values.${value}`)) : []));
    expect(labels.length).toBeGreaterThan(8);
    expect(labels.filter((label) => label.length > 16)).toEqual([]);
  });
});

describe('cancel and progress', () => {
  it.each(IDS.filter((id) => id !== 'gif-speed'))('%s hands the template context to the ffmpeg runner', async (id) => {
    const spy = vi.spyOn(ffmpegKit, 'runFFmpegTask').mockResolvedValue(new File(['x'], 'out'));
    const ctx = { signal: new AbortController().signal, progress: () => {} };
    const file = new File(['x'], 'a.mp4', { type: 'video/mp4' });
    const config = configOf(id);
    await config.run({ id: 'x', file, files: [file, file] }, { ...optionDefaults(config), audio: file }, ctx);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][1]).toBe(ctx);
    spy.mockRestore();
  });
});

describe('a video ffmpeg cannot read', () => {
  beforeEach(() => {
    setup();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    vi.stubGlobal('fetch', async () => new Response(WASM_HEADER));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('comes back as media-unreadable', async () => {
    const ctx = { signal: new AbortController().signal, progress: () => {} };
    const result = await configOf('video-flip').run({ id: 'x', file: new File(['junk'], 'x.mp4', { type: 'video/mp4' }) }, { orientation: 'horizontal' }, ctx);
    expect(result).toMatchObject({ status: 'error', error: { code: 'media-unreadable' } });
  });

  it('shows the "O que aconteceu" box, not the ffmpeg log', async () => {
    const i18n = createI18n({ legacy: false, locale: 'pt', messages: { pt } } as never);
    const w = mount(TemplateArquivos, { props: { config: configOf('video-flip') }, attachTo: document.body, global: { plugins: [i18n] } });
    w.findComponent(DropZone).vm.$emit('files', [new File(['junk'], 'x.mp4', { type: 'video/mp4' })]);
    await flushPromises();
    await w.get('[data-test="run"]').trigger('click');
    await vi.waitFor(() => expect(w.text()).toContain('O que aconteceu'));
    expect(w.text()).toContain('não conseguiu ler este arquivo');
    expect(w.text()).not.toContain('Invalid data found');
    w.unmount();
  });
});
