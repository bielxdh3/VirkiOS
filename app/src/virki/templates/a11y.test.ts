// @vitest-environment jsdom
// What a screen reader user gets from every tool template: spoken names, run announcements, focus, and no serious axe violations.
import { virtual } from '@guidepup/virtual-screen-reader';
import { flushPromises, mount } from '@vue/test-utils';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import type { VkInput, VkOption, VkToolConfig } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';
import { resetToasts } from '../kit/toasts';
import { deferred, fakeConfig, fakeMessages } from './fake-tool';
import DropZone from './parts/DropZone.vue';
import { setup } from './parts/test-utils';
import TemplateArquivos from './TemplateArquivos.vue';
import TemplateDados from './TemplateDados.vue';
import TemplateJuntar from './TemplateJuntar.vue';
import TemplatePaginas from './TemplatePaginas.vue';
import TemplateTexto from './TemplateTexto.vue';
import TemplateVisual from './TemplateVisual.vue';
import TemplateVisualizador from './TemplateVisualizador.vue';

vi.mock('./parts/pdf-thumbs', () => ({ openPdf: async () => ({ numPages: 2, renderPage: async () => {}, destroy: () => {} }) }));

const values = { a: 'Alfa', b: 'Beta' };
const zooOptions: VkOption[] = [
  { kind: 'select', key: 'formato', values: ['a', 'b'], default: 'a' },
  { kind: 'segmented', key: 'nivel', values: ['leve', 'forte'], default: 'leve' },
  { kind: 'number', key: 'largura', min: 1, max: 9, default: 3 },
  { kind: 'range', key: 'qualidade', min: 1, max: 100, default: 75 },
  { kind: 'toggle', key: 'girar' },
  { kind: 'checkbox', key: 'cinza' },
  { kind: 'text', key: 'nome' },
  { kind: 'textarea', key: 'notas' },
  { kind: 'password', key: 'senha' },
  { kind: 'color', key: 'cor', default: '#ff0000' },
  { kind: 'datetime', key: 'quando' },
  { kind: 'secondFile', key: 'extra' },
];
const optionTexts = {
  formato: { label: 'Formato', values },
  nivel: fakeMessages.tools.fake.options.nivel,
  largura: { label: 'Largura' },
  qualidade: { label: 'Qualidade' },
  girar: { label: 'Girar' },
  cinza: { label: 'Tons de cinza' },
  nome: { label: 'Nome' },
  notas: { label: 'Notas' },
  senha: { label: 'Senha' },
  cor: { label: 'Cor' },
  quando: { label: 'Quando' },
  extra: { label: 'Outro arquivo' },
};
const fake = { ...fakeMessages.tools.fake, options: optionTexts, modes: { girar: 'Girar páginas' } };
const messages = (base: object) => ({ ...base, tools: { ...(base as { tools: object }).tools, fake } });
const i18n = (locale: 'pt' | 'en') => createI18n({ legacy: false, locale, messages: { pt: messages(pt), en: messages(en) } } as never);

let w: ReturnType<typeof mount> | undefined;
function open(template: Component, extra: Partial<VkToolConfig> = {}, locale: 'pt' | 'en' = 'pt') {
  // A <main> stands for the app layout, so axe does not report the template for lacking landmarks.
  const main = document.body.appendChild(document.createElement('main'));
  w = mount(template, { props: { config: fakeConfig(extra) }, attachTo: main, global: { plugins: [i18n(locale)] } });
  return w;
}
const wait = async (ms = 30) => {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, ms));
};
const add = async (...files: File[]) => {
  w!.findComponent(DropZone).vm.$emit('files', files);
  await wait();
};
const pdf = (name = 'a.pdf') => new File([new Uint8Array(10)], name, { type: 'application/pdf' });
const el = (test: string) => document.querySelector<HTMLElement>(`[data-test="${test}"]`)!;
/** A keyboard press: the button is focused first, as it would be. */
async function press(test: string) {
  el(test).focus();
  el(test).click();
  await wait();
}

// `VITE_VK_TRANSCRIPT=1` prints what the screen reader said, for reviews.
let testName = '';
function transcript(kind: string, log: string[]) {
  if (import.meta.env.VITE_VK_TRANSCRIPT) {
    console.log(`--- ${testName} (${kind})\n${log.join('\n')}`);
  }
}

/** Reads the whole page from top to bottom and returns what was spoken. */
async function readPage(): Promise<string> {
  await virtual.start({ container: document.body });
  for (let i = 0; i < 400 && (await virtual.lastSpokenPhrase()) !== 'end of document'; i++) {
    await virtual.next();
  }
  const log = await virtual.spokenPhraseLog();
  await virtual.stop();
  transcript('page', log);
  return log.join('\n');
}
/** Listens while `act` happens and returns only what live regions announced. */
async function listen(act: () => Promise<unknown>): Promise<string[]> {
  await virtual.start({ container: document.body });
  await act();
  await wait();
  const log = await virtual.spokenPhraseLog();
  await virtual.stop();
  const spoken = log.filter((phrase) => /^(polite|assertive):/.test(phrase));
  transcript('announced', spoken);
  return spoken;
}
async function seriousViolations() {
  // Colour contrast needs real layout and rendering, which jsdom does not have.
  const { violations } = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } });
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
}

const ok = async (input: VkInput): Promise<VkItemResult> => ({ id: input.id, status: 'ok', name: 'novo.pdf', blob: new Blob(['x']), text: 'PRONTO' });
const broken = async (input: VkInput): Promise<VkItemResult> => ({ id: input.id, status: 'error', error: { code: 'quebrado' } });
const RUNNING = 'polite: Processamento iniciado.';
const READY = 'polite: Resultado pronto.';
const ERROR = 'assertive: O que aconteceu: o arquivo está quebrado. O que fazer: baixe de novo.';

beforeEach(({ task }) => {
  testName = `${task.suite?.name}: ${task.name}`;
  setup();
  resetToasts();
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }));
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  Element.prototype.scrollTo = () => {};
});
afterEach(async () => {
  w?.unmount();
  w = undefined;
  vi.unstubAllGlobals();
});

describe('every option control', () => {
  it('is spoken with a role and its visible label', async () => {
    open(TemplateTexto, { template: 'texto', options: zooOptions, run: ok });
    await wait();
    const page = await readPage();
    for (const phrase of [
      'combobox, Formato',
      'radiogroup, Nível',
      'radio, Leve, checked',
      'spinbutton, Largura',
      'button, Aumentar Largura',
      'button, Diminuir Largura',
      'slider, Qualidade',
      'switch, Girar',
      'checkbox, Tons de cinza',
      'textbox, Nome',
      'textbox, Notas',
      'Senha',
      'button, Mostrar senha',
      'button, Cor',
      'group, Quando',
      'button, Outro arquivo Escolher arquivo',
      'textbox, Texto de entrada',
      'button, Processar',
    ]) {
      expect(page).toContain(phrase);
    }
    expect(page).not.toContain('loading');
    // Decorative icons are not read.
    expect(page).not.toContain('graphics-document');
    expect(await seriousViolations()).toEqual([]);
  });

  it('password: the show button works from the keyboard and says whether it is on', async () => {
    open(TemplateTexto, { template: 'texto', options: zooOptions.filter((o) => o.kind === 'password'), run: ok });
    await wait();
    const eye = document.querySelector<HTMLElement>('[aria-label="Mostrar senha"]')!;
    expect(eye.getAttribute('aria-pressed')).toBe('false');
    eye.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await wait();
    const shown = document.querySelector<HTMLElement>('[aria-label="Mostrar senha"]')!;
    expect(shown.getAttribute('aria-pressed')).toBe('true');
  });

  it('select: opens with the keyboard, exposes its options and follows the active one', async () => {
    open(TemplateTexto, { template: 'texto', options: [zooOptions[0]], run: ok });
    await wait();
    const combo = document.querySelector<HTMLElement>('[role="combobox"]')!;
    const key = async (name: string) => {
      for (const type of ['keydown', 'keyup']) {
        combo.dispatchEvent(new KeyboardEvent(type, { key: name, bubbles: true }));
      }
      await wait(80);
    };
    expect(combo.getAttribute('aria-expanded')).toBe('false');
    combo.focus();
    await key('Enter');
    expect(combo.getAttribute('aria-expanded')).toBe('true');
    const list = document.getElementById(combo.getAttribute('aria-controls')!)!;
    expect(list.getAttribute('role')).toBe('listbox');
    const options = [...list.querySelectorAll('[role="option"]')];
    expect(options.map((o) => [o.textContent, o.getAttribute('aria-selected')])).toEqual([['Alfa', 'true'], ['Beta', 'false']]);
    await key('ArrowDown');
    expect(combo.getAttribute('aria-activedescendant')).toBe(options[1].id);
    await key('Enter');
    expect(combo.getAttribute('aria-expanded')).toBe('false');
    expect(combo.hasAttribute('aria-activedescendant')).toBe(false);
    expect(document.activeElement).toBe(combo);
    expect(combo.textContent).toContain('Beta');
  });
});

describe('texto', () => {
  it('announces the start and the result, and keeps focus with copy and download reachable', async () => {
    const result = deferred<VkItemResult>();
    open(TemplateTexto, { template: 'texto', run: () => result.promise });
    const spoken = await listen(async () => {
      await press('run');
      result.resolve({ id: 'texto', status: 'ok', text: 'PRONTO' });
    });
    expect(spoken).toEqual([RUNNING, READY]);
    expect(document.activeElement).toBe(el('run'));
    expect(await readPage()).toMatch(/textbox, Resultado[\s\S]*button, Copiar[\s\S]*button, Baixar .txt/);
    expect(await seriousViolations()).toEqual([]);
  });

  it('announces the error in plain words, again when it fails again', async () => {
    open(TemplateTexto, { template: 'texto', run: broken, errors: ['quebrado'] });
    expect(await listen(() => press('run'))).toContain(ERROR);
    expect(await listen(() => press('run'))).toContain(ERROR);
    expect(await seriousViolations()).toEqual([]);
  });

  it('speaks English when the page is in English', async () => {
    open(TemplateTexto, { template: 'texto', run: ok }, 'en');
    expect(await listen(() => press('run'))).toContain('polite: Result ready.');
  });

  it('live tools announce the result without a "started" on every keystroke', async () => {
    open(TemplateTexto, { template: 'texto', run: ok, live: true });
    const spoken = await listen(async () => {
      await w!.get('textarea').setValue('a');
      await wait(300);
    });
    expect(spoken).toEqual([READY]);
  });
});

describe('arquivos', () => {
  it('names the drop zone and the actions, announces the run and moves focus to the download', async () => {
    const result = deferred<VkItemResult>();
    open(TemplateArquivos, { run: () => result.promise });
    const uploadPage = await readPage();
    expect(uploadPage).toContain('group, Área para soltar arquivos.');
    expect(uploadPage).toContain('button, escolha arquivos');
    await add(pdf());
    expect(await readPage()).toMatch(/radiogroup, Nível[\s\S]*button, Processar/);
    const spoken = await listen(async () => {
      await press('run');
      expect(document.activeElement).toBe(el('cancel'));
      result.resolve({ id: 'f1', status: 'ok', name: 'novo.pdf', blob: new Blob(['x']) });
    });
    expect(spoken).toContain(RUNNING);
    expect(spoken).toContain(READY);
    expect(document.activeElement).toBe(el('download-one'));
    expect(await readPage()).toContain('button, Baixar PDF');
    expect(await seriousViolations()).toEqual([]);
  });

  it('announces the error and does not drop focus when nothing can be downloaded', async () => {
    open(TemplateArquivos, { run: broken, errors: ['quebrado'] });
    await add(pdf());
    expect(await listen(() => press('run'))).toContain(ERROR);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement!.closest('.vk-act')).not.toBeNull();
    expect(await seriousViolations()).toEqual([]);
  });

  it('does not steal focus from somewhere else when the result arrives', async () => {
    const result = deferred<VkItemResult>();
    open(TemplateArquivos, { run: () => result.promise });
    await add(pdf());
    await press('run');
    const elsewhere = document.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')!;
    elsewhere.focus();
    result.resolve({ id: 'f1', status: 'ok', name: 'novo.pdf', blob: new Blob(['x']) });
    await wait();
    expect(document.activeElement).toBe(elsewhere);
  });
});

describe.each([
  { name: 'juntar', template: TemplateJuntar, files: () => [pdf('a.pdf'), pdf('b.pdf')], extra: {}, controls: ['button, Remover a.pdf', 'radiogroup, Nível'] },
  { name: 'paginas', template: TemplatePaginas, files: () => [pdf()], extra: {}, controls: ['textbox, Páginas', 'button, Girar a página 1', 'radiogroup, Nível'] },
  { name: 'visual', template: TemplateVisual, files: () => [new File(['x'], 'a.png', { type: 'image/png' })], extra: { accept: { mime: ['image/*'], ext: ['.png'] } }, controls: ['image, ', 'radiogroup, Nível'] },
  { name: 'dados', template: TemplateDados, files: () => [new File(['x'], 'a.csv', { type: 'text/csv' })], extra: { data: { load: async () => ({ columns: ['nome'], rows: [['ana']] }) } }, controls: ['Tabela de dados', 'columnheader, nome', 'radiogroup, Nível'] },
])('$name', ({ template, files, extra, controls }) => {
  it('names its controls, announces the run and moves focus to the download', async () => {
    const result = deferred<VkItemResult>();
    open(template, { ...extra, run: () => result.promise });
    await add(...files());
    const page = await readPage();
    for (const phrase of [...controls, 'button, Processar']) {
      expect(page).toContain(phrase);
    }
    const spoken = await listen(async () => {
      await press('run');
      result.resolve({ id: 'x', status: 'ok', name: 'novo.pdf', blob: new Blob(['x']) });
    });
    expect(spoken).toContain(RUNNING);
    expect(spoken).toContain(READY);
    expect(document.activeElement).toBe(el('download-one'));
    expect(await seriousViolations()).toEqual([]);
  });

  it('announces the error and offers to run again from the keyboard', async () => {
    open(template, { ...extra, run: broken, errors: ['quebrado'] });
    await add(...files());
    expect(await listen(() => press('run'))).toContain(ERROR);
    expect(document.activeElement).toBe(el('run'));
    expect(await seriousViolations()).toEqual([]);
  });
});

describe('visualizador', () => {
  const viewer = { modes: [{ id: 'girar', icon: { render: () => null }, run: () => {} }] };

  it('names the toolbar buttons and announces that the document is ready', async () => {
    open(TemplateVisualizador, { template: 'visualizador', options: [], viewer });
    const spoken = await listen(() => add(pdf()));
    expect(spoken).toContain(READY);
    const page = await readPage();
    for (const phrase of ['toolbar, ', 'button, Diminuir', 'button, Aumentar', 'button, Girar páginas']) {
      expect(page).toContain(phrase);
    }
    expect(await seriousViolations()).toEqual([]);
  });

  it('announces a failed mode', async () => {
    open(TemplateVisualizador, { template: 'visualizador', options: [], viewer: { modes: [{ ...viewer.modes[0], run: () => Promise.reject(new Error('x')) }] } });
    await add(pdf());
    const spoken = await listen(async () => {
      document.querySelector<HTMLElement>('[data-mode="girar"]')!.click();
    });
    expect(spoken.some((phrase) => phrase.startsWith('assertive: O que aconteceu:'))).toBe(true);
  });
});
