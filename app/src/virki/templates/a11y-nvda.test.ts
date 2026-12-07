// @vitest-environment jsdom
// Gaps found with NVDA in Edge that the virtual screen reader run did not show.
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import FavoriteButton from '@/components/FavoriteButton.vue';
import AdvancedPanel from './parts/AdvancedPanel.vue';
import DropZone from './parts/DropZone.vue';
import OptionField from './parts/OptionField.vue';
import { setup } from './parts/test-utils';

const options = {
  nivel: { label: 'Nível', values: { leve: 'Leve', forte: 'Forte' }, hints: { leve: 'Reduz pouco.', forte: 'Reduz muito.' } },
  nome: { label: 'Nome', hint: 'Sem a extensão.' },
};
const messages = (base: object) => ({ ...base, tools: { fake: { options, advanced: { imagens: 'Imagens' } } } });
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
});

it('the favourite heart is named by what it does', async () => {
  open(FavoriteButton, { tool: { name: 'x', path: '/x' } });
  await wait();
  expect(document.querySelector('button')!.getAttribute('aria-label')).toBe('Adicionar aos favoritos');
});
