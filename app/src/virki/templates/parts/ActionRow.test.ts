// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '../../../../locales/en.yml';
import ActionRow from './ActionRow.vue';
import { i18nPlugin, setup } from './test-utils';

const mountRow = (props: Record<string, unknown>) =>
  mount(ActionRow, { props: { action: 'Comprimir', running: 'Comprimindo', kind: 'PDF', files: 1, ...props }, global: { plugins: [i18nPlugin()] } });

beforeEach(setup);

describe('ActionRow', () => {
  it('one finished file: "Baixar PDF", no zip', () => {
    const w = mountRow({ done: 1, files: 1 });
    expect(w.get('[data-test="download-one"]').text()).toBe('Baixar PDF');
    expect(w.find('[data-test="download-zip"]').exists()).toBe(false);
  });

  it('three: "Baixar todos" is main and ".zip" is secondary', () => {
    const w = mountRow({ done: 3, files: 3 });
    const buttons = w.findAll('button').map((b) => b.text());
    expect(buttons).toEqual(['Baixar todos', 'Baixar em .zip']);
    expect(w.get('[data-test="download-all"]').classes().join(' ')).toContain('primary');
  });

  it('six: .zip comes first and is the main button', () => {
    const w = mountRow({ done: 6, files: 6 });
    expect(w.findAll('button').map((b) => b.text())).toEqual(['Baixar em .zip', 'Baixar todos']);
    expect(w.get('[data-test="download-zip"]').classes().join(' ')).toContain('primary');
  });

  it('five is still "Baixar todos" first (zip first only above five)', () => {
    expect(mountRow({ done: 5, files: 5 }).findAll('button')[0].text()).toBe('Baixar todos');
  });

  it('stale: "<ação> de novo" with the options-changed note and no download', () => {
    const w = mountRow({ done: 2, files: 2, stale: true });
    expect(w.get('[data-test="rerun"]').text()).toBe('Comprimir de novo');
    expect(w.get('[data-test="stale"]').text()).toBe('Opções mudaram');
    expect(w.find('[data-test="download-all"]').exists()).toBe(false);
  });

  it('ready plus pending: download buttons plus "<ação> os novos" and the estimate', () => {
    const w = mountRow({ done: 1, pending: 2, files: 3, estimate: '8 MB → cerca de 2 MB' });
    expect(w.get('[data-test="run"]').text()).toBe('Comprimir os novos');
    expect(w.get('[data-test="estimate"]').text()).toContain('cerca de 2 MB');
    expect(w.find('[data-test="download-one"]').exists()).toBe(true);
  });

  it('shows how many files failed and how many need a password, with plurals', () => {
    const one = mountRow({ done: 1, failed: 1, locked: 1, files: 3 });
    expect(one.get('[data-test="failed"]').text()).toBe('1 arquivo não pôde ser lido');
    expect(one.get('[data-test="locked"]').text()).toBe('1 arquivo precisa de senha');
    const many = mountRow({ pending: 1, failed: 2, locked: 3, files: 6 });
    expect(many.get('[data-test="failed"]').text()).toBe('2 arquivos não puderam ser lidos');
    expect(many.get('[data-test="locked"]').text()).toBe('3 arquivos precisam de senha');
  });

  it('while running shows Cancelar and the progress, and emits cancel', async () => {
    const w = mountRow({ busy: true, current: 2, total: 5, files: 5 });
    expect(w.text()).toContain('Comprimindo 2 de 5…');
    await w.get('[data-test="cancel"]').trigger('click');
    expect(w.emitted('cancel')).toHaveLength(1);
    expect(w.find('[data-test="run"]').exists()).toBe(false);
  });

  it('empty list and all-locked list disable the main button', () => {
    const empty = mountRow({ files: 0 });
    expect(empty.get('[data-test="run"]').attributes('disabled')).toBeDefined();
    expect(empty.text()).toContain('Adicione um PDF para começar.');
    const locked = mountRow({ files: 1, locked: 1 });
    expect(locked.get('[data-test="run"]').attributes('disabled')).toBeDefined();
  });

  it('empty list of pictures: the article agrees with the noun, in both languages', () => {
    expect(mountRow({ files: 0, kind: 'imagem' }).text()).toContain('Adicione uma imagem para começar.');
    const english = createI18n({ legacy: false, locale: 'en', messages: { en } } as never);
    const w = mount(ActionRow, { props: { action: 'Replace', kind: 'image', files: 0 }, global: { plugins: [english] } });
    expect(w.text()).toContain('Add an image to start.');
  });
});
