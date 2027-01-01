// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import DropZone from '@/virki/templates/parts/DropZone.vue';
import { setup } from '@/virki/templates/parts/test-utils';
import TemplateArquivos from '@/virki/templates/TemplateArquivos.vue';
import { engine, runTool } from '../_omni-utils/fake-ffmpeg';
import './index';
import { WASM_HEADER } from '@/virki/kit/test-wasm';

vi.mock('@ffmpeg/ffmpeg', () => import('../_omni-utils/fake-ffmpeg'));

// jsdom's File has no arrayBuffer(); every browser the app supports does.
const file = (name: string, type: string) => Object.assign(new File(['audio'], name, { type }), { arrayBuffer: async () => new ArrayBuffer(5) });
const song = () => file('My Song.wav', 'audio/wav');
const config = () => vkToolConfigs().find((c) => c.id === 'audio-converter')!;
const i18n = (locale: 'pt' | 'en') => createI18n({ legacy: false, locale, messages: { pt, en } } as never);

beforeEach(() => engine.reset());

describe('audio-converter', () => {
  it('converts to mp3 at 192k by default', async () => {
    const { result, progress } = await runTool('audio-converter', { file: song() });
    expect(engine.commands()).toEqual([['-i', '#1.wav', '-c:a', 'libmp3lame', '-b:a', '192k', '#2.mp3']]);
    expect(result).toMatchObject({ status: 'ok', name: 'My Song.mp3' });
    expect(result.blob?.type).toBe('audio/mpeg');
    expect(progress).toEqual([0.5]);
  });

  it('sets no bitrate for the lossless formats', async () => {
    const { result } = await runTool('audio-converter', { file: song() }, { outputFormat: 'flac' });
    expect(engine.commands()).toEqual([['-i', '#1.wav', '-c:a', 'flac', '#2.flac']]);
    expect(result.blob?.type).toBe('audio/flac');
  });

  it.each([
    ['ogg', 'libvorbis', ['-q:a', '6']],
    ['aac', 'aac', ['-b:a', '192k']],
    ['wav', 'pcm_s16le', []],
  ])('converts to %s with the original codec', async (format, codec, encoderOptions) => {
    await runTool('audio-converter', { file: file('a.flac', 'audio/flac') }, { outputFormat: format });
    expect(engine.commands()).toEqual([['-i', '#1.flac', '-c:a', codec, ...encoderOptions, `#2.${format}`]]);
  });

  it('keeps a file that already has the chosen format', async () => {
    const { result } = await runTool('audio-converter', { file: file('a.MP3', 'audio/mpeg') });
    expect(result).toMatchObject({ status: 'same' });
    expect(engine.execs).toEqual([]);
  });

  it('stops before running anything when already cancelled', async () => {
    const aborted = new AbortController();
    aborted.abort();
    await runTool('audio-converter', { file: song() }, {}, aborted.signal);
    expect(engine.execs).toEqual([]);
  });

  it('reports a file ffmpeg cannot read as media-unreadable, and anything else as media-failed', async () => {
    engine.failLog = 'x.wav: Invalid data found when processing input';
    expect((await runTool('audio-converter', { file: song() })).result).toMatchObject({ status: 'error', error: { code: 'media-unreadable' } });
    engine.failLog = 'Unknown encoder';
    expect((await runTool('audio-converter', { file: song() })).result).toMatchObject({ status: 'error', error: { code: 'media-failed' } });
  });

  it.each(['pt', 'en'] as const)('its three error texts resolve to the shared media texts (%s)', (locale) => {
    const { t } = i18n(locale).global as unknown as { t: (key: string) => string };
    expect(config().errors).toEqual(['media-engine', 'media-unreadable', 'media-failed']);
    for (const code of config().errors!) {
      for (const part of ['what', 'todo']) {
        const shared = t(`vkParts.media.${code.replace('media-', '')}.${part}`);
        expect(shared).not.toContain('vkParts');
        expect(t(`tools.audio-converter.errors.${code}.${part}`)).toBe(shared);
      }
    }
  });
});

describe('audio-converter on screen', () => {
  let w: ReturnType<typeof mount>;
  beforeEach(() => {
    setup();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    // The engine download notice runs before the tool.
    vi.stubGlobal('fetch', async () => new Response(WASM_HEADER));
  });
  afterEach(() => {
    w?.unmount();
    vi.unstubAllGlobals();
  });

  it.each([['pt', 'já está no formato escolhido', 'maior'], ['en', 'already in the chosen format', 'bigger']] as const)('says why a file that already has the format was kept (%s)', async (locale, said, notSaid) => {
    w = mount(TemplateArquivos, { props: { config: config() }, attachTo: document.body, global: { plugins: [i18n(locale)] } });
    w.findComponent(DropZone).vm.$emit('files', [file('musica.mp3', 'audio/mpeg')]);
    await flushPromises();
    await w.get('[data-test="run"]').trigger('click');
    await vi.waitFor(() => expect(w.find('[data-status="same"]').exists()).toBe(true));
    expect(w.text()).toContain(said);
    expect(w.text()).not.toContain(notSaid);
  });

  it('shows the "what happened" box, not the ffmpeg log, for a broken file', async () => {
    engine.failLog = 'x.wav: Invalid data found when processing input';
    w = mount(TemplateArquivos, { props: { config: config() }, attachTo: document.body, global: { plugins: [i18n('pt')] } });
    w.findComponent(DropZone).vm.$emit('files', [song()]);
    await flushPromises();
    await w.get('[data-test="run"]').trigger('click');
    await vi.waitFor(() => expect(w.text()).toContain('não conseguiu ler este arquivo'));
    expect(w.text()).not.toContain('Invalid data');
  });
});
