<script setup lang="ts">
import IconSearch from '~icons/tabler/search';
import { useEventListener } from '@vueuse/core';
import CategoryIcon from './CategoryIcon.vue';
import ToolRow from './ToolRow.vue';
import DownloadButton from './download/DownloadButton.vue';
import { CATEGORIES, type CategoryId, categoryById, classifyTool } from './taxonomy';
import { useTaxonomyLabels } from './taxonomy-labels';
import { useRecentTools } from './recent.store';
import { useToolStore } from '@/tools/tools.store';
import { useFlexSearch } from '@/composable/flexSearch';
import { showcaseApps } from '@/external-tools';
import IconExternalLink from '~icons/tabler/external-link';

const { categoryLabel, subLabel } = useTaxonomyLabels();
const router = useRouter();
const toolStore = useToolStore();
const recentStore = useRecentTools();
const recentTools = computed(() => recentStore.recentTools);
const favoriteTools = computed(() => toolStore.favoriteTools.slice(0, 6));

const query = ref('');
const activeIndex = ref(0);
const input = ref<HTMLInputElement>();

// Same FlexSearch configuration as the command palette (tools only).
const { searchResult } = useFlexSearch({
  search: query,
  data: toolStore.tools.map((tool) => ({ ...tool, keywords: (tool as { keywords?: string[] }).keywords })),
  options: { keys: [{ name: 'name', weight: 2 }, 'description', 'keywords'] },
});

const nativeCount = computed(() => toolStore.tools.filter((tool) => !(tool as { externalUrl?: string }).externalUrl).length);
const categoryMode = ref(false);
const toolResults = computed(() => searchResult.value.slice(0, 6));
const categoryResults = computed(() => {
  const q = query.value.trim().toLowerCase();
  return CATEGORIES.filter((c) => !q || categoryLabel(c.id).toLowerCase().includes(q));
});
type ResultItem = { key: string; to: string; tool?: (typeof toolResults.value)[number]; category?: (typeof CATEGORIES)[number] };
const results = computed<ResultItem[]>(() =>
  categoryMode.value
    ? categoryResults.value.map((c) => ({ key: c.id, to: `/c/${c.id}`, category: c }))
    : toolResults.value.map((t) => ({ key: t.path, to: t.path, tool: t })),
);
watch(query, () => {
  activeIndex.value = 0;
});

function open(path: string) {
  router.push(path);
}

function onKeydown(e: KeyboardEvent) {
  const count = results.value.length;
  if (e.key === 'ArrowDown' && count) {
    e.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % count;
  }
  else if (e.key === 'ArrowUp' && count) {
    e.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + count) % count;
  }
  else if (e.key === 'Enter' && results.value[activeIndex.value]) {
    open(results.value[activeIndex.value].to);
  }
  else if (e.key === 'Escape') {
    categoryMode.value = false;
    query.value = '';
  }
}

useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    input.value?.focus();
  }
  else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) {
      return;
    }
    e.preventDefault();
    query.value = '';
    categoryMode.value = true;
    input.value?.focus();
  }
});

const groups = computed(() => {
  const map = new Map<string, typeof recentTools.value>();
  for (const tool of recentTools.value) {
    const { category } = classifyTool(tool);
    const list = map.get(category) ?? [];
    if (list.length < 4) {
      list.push(tool);
    }
    map.set(category, list);
  }
  return [...map.entries()].slice(0, 3).flatMap(([id, items]) => {
    return [{ category: categoryById(id as CategoryId), items }];
  });
});

function subOf(tool: { path: string; category: string; rawCategory?: string }) {
  return subLabel(classifyTool(tool).subcategory);
}
</script>

<template>
  <div class="console">
    <h1>O que você quer fazer hoje?</h1>

    <div class="field">
      <IconSearch class="search-icon" />
      <input
        ref="input"
        v-model="query"
        type="text"
        placeholder="Buscar ferramenta ou comando"
        aria-label="Buscar ferramenta"
        @keydown="onKeydown"
      >
      <span class="chip">Ctrl K</span>
    </div>

    <div v-if="(categoryMode || query) && results.length" class="results">
      <router-link
        v-for="(r, i) in results"
        :key="r.key"
        :to="r.to"
        class="result-link"
        @mouseenter="activeIndex = i"
      >
        <ToolRow v-if="r.tool" :tool="r.tool" :active="i === activeIndex" />
        <div v-else-if="r.category" class="cat-row" :class="{ active: i === activeIndex }">
          <CategoryIcon :category="r.category.id" :size="34" :solid="i === activeIndex" />
          <span class="cat-name">{{ categoryLabel(r.category.id) }}</span>
          <span v-if="i === activeIndex" class="vk-enter">Enter</span>
        </div>
      </router-link>
    </div>

    <template v-if="favoriteTools.length">
      <h2>Favoritas</h2>
      <div class="favorites">
        <router-link v-for="tool in favoriteTools" :key="tool.path" :to="tool.path" class="card">
          <CategoryIcon :category="classifyTool(tool).category" :size="30" solid />
          <div class="card-text">
            <div class="card-name">{{ tool.name }}</div>
            <div class="card-sub">{{ subOf(tool) }}</div>
          </div>
        </router-link>
      </div>
    </template>

    <h2>Recentes</h2>
    <div v-if="groups.length" class="groups">
      <section
        v-for="g in groups"
        :key="g.category.id"
        class="group"
        :style="{
          background: `color-mix(in srgb, ${g.category.color} 7%, transparent)`,
          borderColor: `color-mix(in srgb, ${g.category.color} 22%, transparent)`,
        }"
      >
        <div class="group-title" :style="{ color: g.category.color }">{{ categoryLabel(g.category.id) }}</div>
        <router-link v-for="tool in g.items" :key="tool.path" :to="tool.path" class="card">
          <CategoryIcon :category="g.category.id" :size="30" solid />
          <div class="card-text">
            <div class="card-name">{{ tool.name }}</div>
            <div class="card-sub">{{ subOf(tool) }}</div>
          </div>
        </router-link>
      </section>
    </div>
    <p v-else class="empty">Comece pela busca acima</p>

    <template v-if="showcaseApps.length">
      <h2>Outras ferramentas legais</h2>
      <div class="showcase">
        <a v-for="app in showcaseApps" :key="app.url" :href="app.url" class="card showcase-card">
          <span class="showcase-icon"><IconExternalLink /></span>
          <div class="card-text">
            <div class="card-name">{{ app.name }}</div>
            <div class="card-sub">{{ app.description }}</div>
          </div>
        </a>
      </div>
    </template>

    <DownloadButton :label="`Baixar todas as ferramentas (${nativeCount})`" :tools="toolStore.tools" zip-name="virki-os-ferramentas.zip" />

    <div class="shortcuts">
      <span><kbd>Ctrl K</kbd> buscar</span>
      <span><kbd>/</kbd> filtrar categoria</span>
    </div>
  </div>
</template>

<style scoped>
.console { max-width: 980px; margin: 0 auto; padding: 48px 24px; color: var(--vk-text); }
h1 { font-size: 26px; font-weight: 700; margin: 0 0 20px; }
h2 { font-size: 16px; font-weight: 600; margin: 32px 0 12px; }
.field { display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 18px; background: var(--vk-surface); border: 1.5px solid var(--vk-brand); border-radius: 12px; }
.field:focus-within { box-shadow: 0 0 0 4px rgba(79, 168, 255, 0.14); }
.search-icon { width: 22px; height: 22px; color: var(--vk-brand); flex: none; }
input { flex: 1; min-width: 0; background: transparent; border: 0; outline: 0; color: var(--vk-text); font: 18px 'JetBrains Mono', monospace; }
.chip, kbd { font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--vk-text-2); background: var(--vk-surface-active); border: 1px solid var(--vk-border); border-radius: 6px; padding: 3px 8px; }
.results { margin-top: 8px; padding: 6px; background: var(--vk-surface); border: 1px solid var(--vk-border); border-radius: 12px; }
.result-link { display: block; text-decoration: none; }
.cat-row { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 10px; color: var(--vk-text); }
.cat-row.active { background: var(--vk-surface-active); }
.cat-name { flex: 1; font-size: 15px; font-weight: 500; }
.favorites { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 900px) { .favorites { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.groups { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
@media (max-width: 900px) { .groups { grid-template-columns: 1fr; } }
.group { padding: 12px; border: 1px solid; border-radius: 14px; display: flex; flex-direction: column; gap: 8px; }
.group-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
.card { display: flex; align-items: center; gap: 10px; padding: 8px; background: var(--vk-surface); border-radius: 10px; text-decoration: none; color: var(--vk-text); }
.card-text { min-width: 0; }
.card-name { font-size: 14px; font-weight: 500; }
.card-sub { font-size: 12px; color: var(--vk-text-2); }
.empty { color: var(--vk-text-2); }
.showcase { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.showcase-card { border: 1px dashed var(--vk-border); }
.showcase-card .card-sub { white-space: normal; }
.showcase-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 30px; height: 30px; border-radius: 8px; color: var(--vk-brand); background: color-mix(in srgb, var(--vk-brand) 16%, transparent); }
.shortcuts { display: flex; gap: 20px; margin-top: 32px; font-size: 12px; color: var(--vk-text-2); }
.shortcuts kbd { margin-right: 6px; }
@media (max-width: 600px) { .chip, .shortcuts { display: none; } input { font-size: 16px; } }
</style>
