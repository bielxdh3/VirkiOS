/*
 * Logica da Security Checklist, adaptada de MyIP (https://github.com/jason5ng32/MyIP,
 * frontend/components/advanced-tools/SecurityChecklist.vue, commit bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf).
 * Copyright (c) jason5ng32, licenca AGPL-3.0. As regras de contagem/filtro sao as do componente original,
 * extraidas para funcoes puras; o conteudo vem de data/*.json (locales/security-checklist/*.json do MyIP).
 */

export type Priority = 'Basic' | 'Optional' | 'Essential' | 'Advanced';
export type Mark = 'checked' | 'ignored';
/** slug do item -> marca; item sem entrada = nao verificado. */
export type Progress = Record<string, Mark>;
export type Filter = 'all' | 'unchecked' | 'checked' | 'ignored';
export type CountAction = 'total' | 'ignored' | 'checked' | 'percentage';

export interface ChecklistItem {
  slug: string;
  point: string;
  details: string;
  priority: Priority;
}

export interface ChecklistCategory {
  slug: string;
  title: string;
  description: string;
  intro: string;
  checklist: ChecklistItem[];
}

export const PRIORITIES: Priority[] = ['Basic', 'Optional', 'Essential', 'Advanced'];
export const FILTERS: Filter[] = ['all', 'unchecked', 'checked', 'ignored'];

/** Idioma do conjunto de dados para o locale do portal (o MyIP tem en e pt-BR; o resto cai em en). */
export function dataLocaleFor(locale: string): 'en' | 'pt-BR' {
  return locale === 'pt' || locale.startsWith('pt-') ? 'pt-BR' : 'en';
}

export function markOf(progress: Progress, slug: string): Mark | '' {
  return progress[slug] ?? '';
}

function withMark(progress: Progress, slug: string, mark: Mark | ''): Progress {
  const { [slug]: _removed, ...rest } = progress;
  return mark ? { ...rest, [slug]: mark } : rest;
}

/** Marca/desmarca. Item ignorado nao pode ser marcado (igual ao original). */
export function toggleCheck(progress: Progress, slug: string): Progress {
  const mark = markOf(progress, slug);
  if (mark === 'ignored') {
    return progress;
  }
  return withMark(progress, slug, mark === 'checked' ? '' : 'checked');
}

/** Ignora/reativa. Ignorar limpa a marca de verificado (igual ao original). */
export function toggleIgnore(progress: Progress, slug: string): Progress {
  return withMark(progress, slug, markOf(progress, slug) === 'ignored' ? '' : 'ignored');
}

export function countItems(
  categories: ChecklistCategory[],
  progress: Progress,
  { action, category, priority }: { action: CountAction; category?: string; priority?: Priority },
): number {
  let total = 0;
  let ignored = 0;
  let checked = 0;
  for (const cat of categories) {
    if (category && category !== 'all' && cat.slug !== category) {
      continue;
    }
    for (const item of cat.checklist) {
      if (priority && item.priority !== priority) {
        continue;
      }
      total += 1;
      const mark = markOf(progress, item.slug);
      ignored += mark === 'ignored' ? 1 : 0;
      checked += mark === 'checked' ? 1 : 0;
    }
  }
  switch (action) {
    case 'total':
      return total;
    case 'ignored':
      return ignored;
    case 'checked':
      return checked;
    case 'percentage': {
      const denominator = total - ignored;
      return denominator === 0 ? 100 : Math.round((checked / denominator) * 100);
    }
  }
}

export function filterItems(items: ChecklistItem[], progress: Progress, filter: Filter): ChecklistItem[] {
  switch (filter) {
    case 'ignored':
      return items.filter((item) => markOf(progress, item.slug) === 'ignored');
    case 'checked':
      return items.filter((item) => markOf(progress, item.slug) === 'checked');
    case 'unchecked':
      return items.filter((item) => markOf(progress, item.slug) === '');
    default:
      return items;
  }
}
