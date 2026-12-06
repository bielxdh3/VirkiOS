// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import pt from '../../../locales/pt.yml';
import en from '../../../locales/en.yml';
import { defineVkTool, findMissingI18n, vkToolConfigs } from './define-vk-tool';
import type { VkToolConfig } from './define-vk-tool';

const Icon = defineComponent({ render: () => null });

const base = (id: string, extra: Partial<VkToolConfig> = {}): VkToolConfig => ({
  id,
  template: 'arquivos',
  category: 'PDF',
  icon: Icon,
  source: { original: 'bentopdf', license: 'AGPL-3.0' },
  options: [{ kind: 'segmented', key: 'nivel', values: ['a', 'b'], default: 'a' }],
  run: async (input) => ({ id: input.id, status: 'ok' }),
  ...extra,
});

describe('defineVkTool', () => {
  it('returns a normal Tool with route, category, source and template', () => {
    const tool = defineVkTool(base('vk-sample-a', { keywords: ['pdf'] }));
    expect(tool.path).toBe('/vk-sample-a');
    expect(tool.category).toBe('PDF');
    expect(tool.keywords).toEqual(['pdf']);
    expect(tool.source).toEqual({ original: 'bentopdf', virki: undefined, license: 'AGPL-3.0' });
    expect(tool.vk?.template).toBe('arquivos');
    expect(typeof tool.component).toBe('function');
    expect(tool.isNew).toBe(false);
  });

  it('requires a hint text for options with warnWhen', () => {
    const cfg = base('vk-sample-d', { options: [{ kind: 'toggle', key: 'perda', warnWhen: () => true }] });
    const msgs = { tools: { 'vk-sample-d': { title: 'T', description: 'D', action: 'A', running: 'R', kind: 'K', options: { perda: { label: 'L' } } } } };
    expect(findMissingI18n(cfg, msgs)).toEqual(['tools.vk-sample-d.options.perda.hint']);
  });

  it('requires a label for every value of select and segmented options', () => {
    const cfg = base('vk-sample-f', { options: [{ kind: 'segmented', key: 'nivel', values: ['a', 'b'] }] });
    const msgs = { tools: { 'vk-sample-f': { title: 'T', description: 'D', action: 'A', running: 'R', kind: 'K', options: { nivel: { label: 'L', values: { a: 'A' } } } } } };
    expect(findMissingI18n(cfg, msgs)).toEqual(['tools.vk-sample-f.options.nivel.values.b']);
  });

  it('lets a re-evaluated module replace its entry when hot reloading', () => {
    vi.stubGlobal('__VK_HOT__', true);
    defineVkTool(base('vk-sample-e'));
    expect(() => defineVkTool(base('vk-sample-e'))).not.toThrow();
    vi.unstubAllGlobals();
  });

  it('refuses a duplicate id and keeps a registry', () => {
    defineVkTool(base('vk-sample-b'));
    expect(() => defineVkTool(base('vk-sample-b'))).toThrow(/already defined/);
    expect(vkToolConfigs().some((c) => c.id === 'vk-sample-b')).toBe(true);
  });
});

describe('i18n completeness', () => {
  const full = (id: string) => ({
    tools: { [id]: { title: 'T', description: 'D', action: 'A', running: 'R', kind: 'K', options: { nivel: { label: 'Nível', values: { a: 'A', b: 'B' } } }, advanced: { g: 'Grupo' }, errors: { x: { what: 'o quê', todo: 'o que fazer' } } } },
  });
  const cfg = base('vk-sample-c', {
    advanced: [{ group: 'g', icon: Icon, options: [{ kind: 'toggle', key: 'extra' }] }],
    errors: ['x'],
  });

  it('lists every key missing from a locale', () => {
    const messages = full('vk-sample-c');
    expect(findMissingI18n(cfg, messages)).toEqual(['tools.vk-sample-c.options.extra.label']);
  });

  it('fails for an option without text in en even if pt has it', () => {
    const withExtra = { tools: { 'vk-sample-c': { ...full('vk-sample-c').tools['vk-sample-c'], options: { nivel: { label: 'a', values: { a: 'A', b: 'B' } }, extra: { label: 'b' } } } } };
    expect(findMissingI18n(cfg, withExtra)).toEqual([]);
    expect(findMissingI18n(cfg, full('vk-sample-c'))).not.toEqual([]);
  });

  it('every real Virki tool has all texts in pt.yml and en.yml', async () => {
    const raw = import.meta.glob('../../tools/*/index.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const files = Object.entries(raw).filter(([, text]) => text.includes('defineVkTool('));
    const problems: string[] = [];
    for (const [file] of files) {
      const dir = file.split('/')[3];
      await import(/* @vite-ignore */ `../../tools/${dir}/index.ts`);
    }
    for (const config of vkToolConfigs().filter((c) => !c.id.startsWith('vk-sample'))) {
      for (const [name, messages] of [['pt', pt], ['en', en]] as const) {
        problems.push(...findMissingI18n(config, messages).map((k) => `${name}: ${k}`));
      }
    }
    expect(problems).toEqual([]);
  });
});
