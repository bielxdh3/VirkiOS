// @vitest-environment jsdom
// Gaps found with NVDA in Edge that the virtual screen reader run did not show.
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { clearEngineCache } from '../kit/engines';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import FavoriteButton from '@/components/FavoriteButton.vue';
import VkToasts from '../kit/VkToasts.vue';
import { resetToasts, useToasts } from '../kit/toasts';
import { fakeConfig, fakeMessages } from './fake-tool';
import TemplateArquivos from './TemplateArquivos.vue';
import TemplateJuntar from './TemplateJuntar.vue';
import TemplateVisual from './TemplateVisual.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import DataTable from './parts/DataTable.vue';
import DropZone from './parts/DropZone.vue';
import FileList from './parts/FileList.vue';
import OptionField from './parts/OptionField.vue';
import PageGrid from './parts/PageGrid.vue';
import { setup } from './parts/test-utils';

const options = {
  nivel: { label: 'Nível', values: { leve: 'Leve', forte: 'Forte' }, hints: { leve: 'Reduz pouco.', forte: 'Reduz muito.' } },
  nome: { label: 'Nome', hint: 'Sem a extensão.' },
};
const messages = (base: object) => ({ ...base, tools: { fake: { ...fakeMessages.tools.fake, options, advanced: { imagens: 'Imagens' } } } });
const i18n = (locale: 'pt' | 'en' = 'pt') => createI18n({ legacy: false, locale, messages: { pt: messages(pt), en: messages(en) } } as never);

const wait = async () => {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 30));
};
/** The text of every live region, which is what a screen reader reads without being asked. */
const live = () => [...document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')].map((e) => e.textContent!.trim()).filter(Boolean);
const description = (target: Element) => (target.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent?.trim()).join('');

let w: ReturnType<typeof mount> | undefined;
const open = (component: object, props: object, plugin = i18n()) => {
  w = mount(component as never, { props: props as never, attachTo: document.body, global: { plugins: [plugin] } });
  return w;
};

beforeEach(() => setup());
afterEach(() => {
  w?.unmount();
  w = undefined;
  resetToasts();
  vi.unstubAllGlobals();
});

describe('option hints', () => {
  const nivel = { kind: 'segmented', key: 'nivel', values: ['leve', 'forte'], default: 'leve' };

  it('stay silent on opening and when the language arrives, and are announced when the value changes', async () => {
    const plugin = i18n('en');
    open(OptionField, { toolId: 'fake', option: nivel, modelValue: 'leve' }, plugin);
    await wait();
    (plugin.global.locale as unknown as { value: string }).value = 'pt';
    await wait();
    expect(live()).toEqual([]);
    await w!.setProps({ modelValue: 'forte' } as never);
    await wait();
    expect(live()).toEqual(['Reduz muito.']);
  });

  it('are the description of a text field', async () => {
    open(OptionField, { toolId: 'fake', option: { kind: 'text', key: 'nome' }, modelValue: '' });
    await wait();
    expect(description(document.querySelector('input')!)).toBe('Sem a extensão.');
    await w!.setProps({ modelValue: 'a' } as never);
    await wait();
    expect(live()).toEqual([]);
  });

  it('are the description of a group of choices', async () => {
    open(OptionField, { toolId: 'fake', option: nivel, modelValue: 'leve' });
    await wait();
    expect(description(document.querySelector('[role="radiogroup"]')!)).toBe('Reduz pouco.');
  });
});

it('the advanced button name keeps its title and its count apart', async () => {
  open(AdvancedPanel, { toolId: 'fake', groups: [{ group: 'imagens', icon: { render: () => null }, options: [{ kind: 'checkbox', key: 'nome' }, { kind: 'text', key: 'nome' }] }], modelValue: {} });
  expect(document.querySelector('button')!.getAttribute('aria-label')).toBe('Avançado, 2 ajustes');
});

describe('drop zone', () => {
  const choose = async (...names: string[]) => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { configurable: true, value: names.map((n) => new File(['x'], n)) });
    input.dispatchEvent(new Event('change'));
    await wait();
  };

  it('says which file was added, and how many when there are several', async () => {
    open(DropZone, {});
    expect(live()).toEqual([]);
    await choose('a.pdf');
    expect(live()).toEqual(['Arquivo adicionado: a.pdf']);
    await choose('a.pdf', 'b.pdf');
    expect(live()).toEqual(['2 arquivos adicionados']);
  });

  it('changes the announced text when the same message comes again, or the browser reports no change', async () => {
    open(DropZone, {});
    const region = () => document.querySelector('[aria-live]')!.textContent;
    const said: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      await choose('a.pdf');
      said.push(region());
    }
    expect(said.map((s) => s!.trim())).toEqual(Array.from({ length: 3 }, () => 'Arquivo adicionado: a.pdf'));
    expect(said[1]).not.toBe(said[0]);
    expect(said[2]).not.toBe(said[1]);
  });
});

it('the favourite heart is named by what it does', async () => {
  open(FavoriteButton, { tool: { name: 'x', path: '/x' } });
  await wait();
  expect(document.querySelector('button')!.getAttribute('aria-label')).toBe('Adicionar aos favoritos');
});

it('the notices say their text, not only the name of their button', () => {
  open(VkToasts, {});
  // NVDA reads added text only when the region counts "text" as relevant (the default does).
  const relevant = document.querySelector('.vk-toasts')!.getAttribute('aria-relevant');
  expect(relevant ?? 'additions text').toContain('text');
});

it('the notices keep their text and their button as separate words', async () => {
  open(VkToasts, {});
  useToasts().undoToast({ label: 'a.pdf removido', onUndo: () => {} });
  useToasts().notice({ text: 'Arquivo recusado', tone: 'warn' });
  await wait();
  const [notice, undo] = [...document.querySelectorAll('.vk-toast')];
  expect(undo.textContent).toMatch(/a\.pdf removido\s+Desfazer/);
  expect(notice.textContent).toMatch(/Arquivo recusado\s/);
});

describe('removing keeps the keyboard in the list', () => {
  const press = async (name: string) => {
    const button = document.querySelector<HTMLElement>(`button[aria-label="${name}"]`)!;
    button.focus();
    button.click();
    await wait();
  };
  const focused = () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.className;

  it('in a file list: the next file, then the one before', async () => {
    const items = ['a', 'b', 'c'].map((n, i) => ({ id: n, seq: i + 1, name: `${n}.pdf`, size: 1, status: 'pending' }));
    open(FileList, { items, 'onUpdate:items': (next: object[]) => w!.setProps({ items: next } as never) });
    await press('Remover b.pdf');
    expect(focused()).toBe('Remover c.pdf');
    await press('Remover c.pdf');
    expect(focused()).toBe('Remover a.pdf');
  });

  it('in the files to merge: the next file, and the drop zone when none is left', async () => {
    open(TemplateJuntar, { config: fakeConfig({ template: 'juntar' }) });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { configurable: true, value: ['a.pdf', 'b.pdf'].map((n) => new File(['%PDF'], n, { type: 'application/pdf' })) });
    input.dispatchEvent(new Event('change'));
    await wait();
    await press('Remover a.pdf');
    expect(focused()).toBe('Remover b.pdf');
    await press('Remover b.pdf');
    expect(document.activeElement?.classList.contains('vk-drop')).toBe(true);
  });

  it('in the page grid', async () => {
    const pages = [1, 2, 3].map((number) => ({ number, rotation: 0 }));
    open(PageGrid, { pages, selected: [], render: async () => {}, 'onUpdate:pages': (next: object[]) => w!.setProps({ pages: next } as never) });
    await press('Apagar a página 2');
    expect(focused()).toBe('Apagar a página 3');
  });

  it('does not take focus that is somewhere else', async () => {
    const items = ['a', 'b'].map((n, i) => ({ id: n, seq: i + 1, name: `${n}.pdf`, size: 1, status: 'pending' }));
    open(FileList, { items, 'onUpdate:items': (next: object[]) => w!.setProps({ items: next } as never) });
    document.querySelector<HTMLElement>('button[aria-label="Remover a.pdf"]')!.click();
    await wait();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('editing a table cell', () => {
  const edit = async (key: 'Enter' | 'Escape') => {
    open(DataTable, { columns: ['nome'], rows: [['ana'], ['bia']], 'onUpdate:rows': (rows: string[][]) => w!.setProps({ rows } as never) });
    await wait();
    const cell = document.querySelector<HTMLElement>('[data-cell="1-0"]')!;
    cell.focus();
    cell.click();
    await wait();
    const input = document.querySelector<HTMLInputElement>('[data-editing] input')!;
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    await wait();
  };

  it.each(['Enter', 'Escape'] as const)('returns to the cell after %s', async (key) => {
    await edit(key);
    expect(document.querySelector('[data-editing]')).toBeNull();
    expect(document.activeElement?.getAttribute('data-cell')).toBe('1-0');
  });
});

// Found while recording with NVDA: in a real browser, saving after an edit threw inside Naive's cell tooltip (jsdom does
// not reproduce it), so the cells must not be wrapped in one. The full value stays available on hover.
it('table cells carry no tooltip component and keep the full value on hover', async () => {
  open(DataTable, { columns: ['nome'], rows: [['um nome bem comprido']] });
  await wait();
  expect(document.querySelector('.n-ellipsis')).toBeNull();
  const text = document.querySelector('[data-cell="0-0"] [title]');
  expect(text?.getAttribute('title')).toBe('um nome bem comprido');
});

describe.each([
  ['arquivos', TemplateArquivos],
  ['juntar', TemplateJuntar],
  ['visual', TemplateVisual],
])('the one-time engine download (%s)', (template, component) => {
  let finish: (response: Response) => void = () => {};
  const button = (name: string) => document.querySelector<HTMLButtonElement>(`[data-test="${name}"]`)!;
  const status = () => document.querySelector('[data-test="run-status"]')!;

  /** Files added and run pressed: the engine download is waiting on the network. */
  const start = async () => {
    clearEngineCache();
    // Like the browser, an aborted download rejects.
    vi.stubGlobal('fetch', vi.fn<typeof fetch>((_url, init) => new Promise<Response>((resolve, reject) => {
      finish = resolve;
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })));
    const run = async (input: { id: string }) => ({ id: input.id, status: 'ok' as const, name: 'x.pdf', blob: new Blob(['x']) });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    open(component, { config: fakeConfig({ template: template as 'juntar', engine: 'qpdf', run }) });
    w!.findComponent(DropZone).vm.$emit('files', [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')]);
    await wait();
    const region = status();
    button('run').click();
    await wait();
    return region;
  };

  it('is announced in the region that was on the page before it started', async () => {
    const region = await start();
    expect(region.textContent).toContain('precisa baixar');
    finish(new Response(new Uint8Array(4)));
    await wait();
    expect(region.textContent).not.toContain('precisa baixar');
  });

  it('leaves focus on the run button when it is cancelled', async () => {
    const region = await start();
    button('engine-cancel').focus();
    button('engine-cancel').click();
    await wait();
    expect(document.activeElement).toBe(button('run'));
    expect(region.textContent).not.toContain('precisa baixar');
  });

  it('keeps focus on the tool when it ends while its cancel button has focus', async () => {
    await start();
    button('engine-cancel').focus();
    finish(new Response(new Uint8Array(4)));
    await wait();
    expect(document.activeElement?.closest('.vk-act')).not.toBeNull();
  });

  it('keeps focus on the tool when it fails and is tried again', async () => {
    const region = await start();
    button('engine-cancel').focus();
    finish(new Response('', { status: 404 }));
    await wait();
    expect(document.activeElement).toBe(button('run'));
    expect(region.textContent).not.toContain('precisa baixar');
    button('engine-retry').focus();
    button('engine-retry').click();
    await wait();
    expect(document.activeElement).toBe(button('run'));
    expect(region.textContent).toContain('precisa baixar');
  });
});
