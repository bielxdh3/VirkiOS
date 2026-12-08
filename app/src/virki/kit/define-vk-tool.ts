import type { Component } from 'vue';
import { defineTool } from '@/tools/tool';
import type { Tool } from '@/tools/tools.types';
import { translate as t } from '@/plugins/i18n.plugin';
import type { EngineId, Capability } from './engines';
import type { FileAccept, FileLimits } from './file-check';
import type { JobContext, VkItemResult } from './job-runner';
import { templateFor } from '../templates';

export { defineVkTool, vkToolConfigs, findMissingI18n, requiredI18nKeys };
export type { VkDataSet, VkViewerMode, VkViewerState, VkToolConfig, VkOption, VkTemplate, VkInput, VkRunContext };

type VkTemplate = 'texto' | 'arquivos' | 'juntar' | 'paginas' | 'visual' | 'dados' | 'visualizador';

interface VkOptionBase {
  key: string;
  default?: unknown;
  /** Returns true when the value deserves the orange hint. */
  warnWhen?: (value: never) => boolean;
  /** Other options this one rewrites when it changes (main options only, not `advanced`). */
  sets?: (value: never) => Record<string, unknown>;
}

type VkOption =
  | (VkOptionBase & { kind: 'text' | 'textarea' | 'password' | 'color' | 'datetime' | 'pageRange' | 'timeRange' | 'rows' })
  | (VkOptionBase & { kind: 'secondFile'; accept?: string })
  | (VkOptionBase & { kind: 'number'; unit?: string; min?: number; max?: number; step?: number })
  | (VkOptionBase & { kind: 'range'; min: number; max: number; step?: number })
  | (VkOptionBase & { kind: 'select' | 'segmented'; values: string[] })
  | (VkOptionBase & { kind: 'toggle' | 'checkbox' });

/** Rows of text under named columns (what the Dados template shows and edits). */
interface VkDataSet {
  columns: string[];
  rows: string[][];
}

interface VkViewerState {
  file: File;
  pageCount: number;
  zoom: number;
  /** For toggle modes: the new on/off state. */
  active: boolean;
  notice: (text: string) => void;
}

/** A button of the viewer's toolbar. Its label is the text `tools.<id>.modes.<id>`. */
interface VkViewerMode {
  id: string;
  icon: Component;
  toggle?: boolean;
  run: (state: VkViewerState) => void | Promise<void>;
}

interface VkInput {
  id: string;
  /** Typed by the user for a locked file. */
  password?: string;
  /** Visual template: where to crop, as fractions (0 to 1) of the image. */
  crop?: { x: number; y: number; w: number; h: number };
  /** Visual template: natural size in pixels of the picture or video, as the browser opened it. */
  size?: { w: number; h: number };
  /** Paginas template: the pages in their final order (original number and clockwise rotation); `selected` are the ticked ones. */
  pages?: { number: number; rotation: number }[];
  selected?: number[];
  /** Dados template: the table as edited. */
  dataset?: VkDataSet;
  file?: File;
  files?: File[];
  text?: string;
}

/**
 * What a tool's `run` gets: the abort signal and `progress(0..1)`. There is no engine loader here on purpose: a tool that
 * needs a WASM engine imports `loadEngine` from `kit/engines` itself (the cache makes a second call cheap), and the
 * download message, progress and retry come from `config.engine` (TemplateArquivos wires the EngineLoader today; the
 * other templates get it with the first PDF tool that needs it).
 */
type VkRunContext = JobContext;

interface VkToolConfig {
  /** Route slug: the tool opens at `/<id>`. */
  id: string;
  template: VkTemplate;
  /** Category as the other tools write it (e.g. 'PDF'). */
  category: string;
  icon: Component;
  keywords?: string[];
  source: { original: string | null; license: 'MIT' | 'AGPL-3.0' | 'GPL-3.0'; virki?: string };
  accept?: FileAccept;
  limits?: FileLimits & { maxFiles?: number };
  options: VkOption[];
  advanced?: { group: string; icon: Component; options: VkOption[] }[];
  engine?: EngineId;
  /** Error codes the tool can raise; each needs `errors.<code>.what` and `.todo` texts. */
  errors?: string[];
  /**
   * Processes one input. Conventions: a file that needs a password returns status `locked`; after the user typed one
   * (`input.password`) a wrong password returns `locked` with `error.code: 'wrong-password'`. Other failures return
   * status `error` with a code listed in `errors`. Stop work when `ctx.signal` aborts.
   */
  run: (input: VkInput, opts: Record<string, unknown>, ctx: VkRunContext) => Promise<VkItemResult>;
  estimate?: (input: VkInput, opts: Record<string, unknown>) => number;
  capabilities?: Capability[];
  /**
   * Run by itself 250 ms after the last change instead of waiting for a button. Texto template: typing and options.
   * Visual template: opening the file, options and the crop area.
   */
  live?: boolean;
  /** Texto template: the tool has no input box (e.g. a generator). */
  noInput?: boolean;
  /** Dados template: reads the file into a table (the tool's `run` writes the edited table back). */
  data?: { load: (file: File) => Promise<VkDataSet> };
  /** Visualizador template: the buttons the tool adds to the viewer's toolbar. */
  viewer?: { modes: VkViewerMode[] };
  /**
   * Visual template: what the screen offers on the original. `media` is what the tool opens (default 'image').
   * `pick` is the key of a `color` option: a click on the original image writes that pixel's `#rrggbb` there
   * (images only; do not combine with `crop`, whose box would take the clicks). `pickUnticks` is the key of a
   * `checkbox` option that makes the picked colour unused: picking a colour unticks it.
   */
  visual?: { crop?: boolean; pick?: string; pickUnticks?: string; media?: 'image' | 'video' };
  /** Arquivos template: show the first result next to the list. */
  preview?: 'image' | 'audio' | 'video' | 'pdf';
  /** Replaces the template's screen. */
  component?: () => Promise<Component>;
}

const registry = new Map<string, VkToolConfig>();
const vkToolConfigs = (): VkToolConfig[] => [...registry.values()];

/** Every text a tool must have in pt and en. */
function requiredI18nKeys(config: VkToolConfig): string[] {
  const p = `tools.${config.id}`;
  const keys = [`${p}.title`, `${p}.description`];
  if (config.template !== 'visualizador') {
    keys.push(`${p}.action`);
  }
  for (const mode of config.viewer?.modes ?? []) {
    keys.push(`${p}.modes.${mode.id}`);
  }
  if (['arquivos', 'juntar', 'paginas', 'visual', 'dados'].includes(config.template)) {
    keys.push(`${p}.running`, `${p}.kind`);
  }
  if (config.template === 'texto') {
    keys.push(`${p}.output.label`);
    if (!config.noInput) {
      keys.push(`${p}.input.label`);
    }
  }
  const addOption = (o: VkOption) => {
    keys.push(`${p}.options.${o.key}.label`);
    if ('values' in o) {
      o.values.forEach((v) => keys.push(`${p}.options.${o.key}.values.${v}`));
    }
    if (o.warnWhen) {
      keys.push(`${p}.options.${o.key}.hint`);
    }
  };
  config.options.forEach(addOption);
  for (const g of config.advanced ?? []) {
    keys.push(`${p}.advanced.${g.group}`);
    g.options.forEach(addOption);
  }
  for (const code of config.errors ?? []) {
    keys.push(`${p}.errors.${code}.what`, `${p}.errors.${code}.todo`);
  }
  return keys;
}

function lookup(messages: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), messages);
}

/** Keys without a non-empty text in the given messages (a parsed locale file). */
function findMissingI18n(config: VkToolConfig, messages: unknown): string[] {
  return requiredI18nKeys(config).filter((key) => {
    const value = lookup(messages, key);
    // Locale files may arrive precompiled (functions or message trees), so only absence and empty text count as missing.
    return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
  });
}

/** Registers a Virki-made tool as a normal tool: route, search and category work as for any other. */
function defineVkTool(config: VkToolConfig): Tool {
  // Hot reload re-evaluates a tool module: replacing its entry is right there, a real duplicate is not.
  const hot = (Boolean(import.meta.hot) && import.meta.env.MODE !== 'test') || Boolean((globalThis as Record<string, unknown>).__VK_HOT__);
  if (registry.has(config.id) && !hot) {
    throw new Error(`Virki tool "${config.id}" is already defined`);
  }
  registry.set(config.id, config);
  return defineTool({
    name: t(`tools.${config.id}.title`),
    path: `/${config.id}`,
    description: t(`tools.${config.id}.description`),
    keywords: config.keywords ?? [config.id],
    component: config.component ?? templateFor(config),
    icon: config.icon,
    category: config.category,
    source: { original: config.source.original, virki: config.source.virki, license: config.source.license },
    vk: { template: config.template },
  });
}
