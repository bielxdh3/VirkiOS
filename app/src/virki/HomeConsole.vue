<script setup lang="ts">
import IconSearch from '~icons/tabler/search';
import { useEventListener } from '@vueuse/core';
import CategoryIcon from './CategoryIcon.vue';
import ToolRow from './ToolRow.vue';
import DownloadButton from './download/DownloadButton.vue';
import { CATEGORIES, type CategoryId, categoryById, classifyTool } from './taxonomy';
import { useTaxonomyLabels } from './taxonomy-labels';
import { useRecentTools } from './recent.store';
import { searchToolsByIntent } from './search-intents';
import { fetchMostUsedToolPaths } from './tool-stats';
import { useToolStore } from '@/tools/tools.store';
import { showcaseApps } from '@/external-tools';
import IconExternalLink from '~icons/tabler/external-link';
import IconDice from '~icons/tabler/dice-5';
import { useI18n } from 'vue-i18n';
import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
import { useVirkiSession } from '@/virki/auth/session';
import enMessages from '../../locales/en.yml';

type ToolLocalePhrases = { title?: string; description?: string };
type LocaleMessages = { tools?: Record<string, ToolLocalePhrases> };
const enToolPhrases = (enMessages as LocaleMessages).tools ?? {};
const ptToolPhrases = shallowRef<Record<string, ToolLocalePhrases>>({});
void import('../../locales/pt.yml').then(({ default: messages }) => {
  ptToolPhrases.value = (messages as LocaleMessages).tools ?? {};
}).catch(() => {});

const { categoryLabel, subLabel } = useTaxonomyLabels();
const { t } = useI18n({ useScope: 'global' });
const router = useRouter();
const toolStore = useToolStore();
const recentStore = useRecentTools();
const session = useVirkiSession();
const recentTools = computed(() => recentStore.recentTools);
const favoriteTools = computed(() => toolStore.favoriteTools.slice(0, 6));
const mostUsedPaths = ref<string[]>([]);
const mostUsedTools = computed(() => mostUsedPaths.value
  .map((path) => toolStore.tools.find((tool) => tool.path === path))
  .filter((tool): tool is (typeof toolStore.tools)[number] => Boolean(tool)));
const isDiceRolling = ref(false);
const seenRandomToolsKey = 'virkiDiscoverySeenRandomTools';
let diceAnimationTimer: ReturnType<typeof setTimeout> | undefined;

const query = ref('');
const activeIndex = ref(0);
const input = ref<HTMLInputElement>();

const searchableTools = computed(() => toolStore.tools.map((tool) => {
  const key = tool.path.replace(/\//g, '');
  const en = enToolPhrases[key];
  const pt = ptToolPhrases.value[key];
  return {
    ...tool,
    searchTerms: [en?.title, en?.description, pt?.title, pt?.description].filter((term): term is string => Boolean(term)),
  };
}));

const nativeCount = computed(() => toolStore.tools.filter((tool) => !(tool as { externalUrl?: string }).externalUrl).length);
const categoryMode = ref(false);
const toolResults = computed(() => searchToolsByIntent(query.value, searchableTools.value).slice(0, 6));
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

function getSeenRandomToolPaths(): string[] {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(seenRandomToolsKey) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((path): path is string => typeof path === 'string') : [];
  }
  catch {
    return [];
  }
}

function rollRandomTool() {
  const eligible = toolStore.tools.filter((tool) => !tool.requiresLogin || session.state.value === 'signedIn');
  if (!eligible.length) {
    return;
  }

  const eligiblePaths = new Set(eligible.map(({ path }) => path));
  const seen = new Set(getSeenRandomToolPaths().filter((path) => eligiblePaths.has(path)));
  const unseen = eligible.filter((tool) => !seen.has(tool.path));
  const pool = unseen.length ? unseen : eligible;
  if (!unseen.length) {
    seen.clear();
  }

  const index = Math.min(pool.length - 1, Math.floor(Math.random() * pool.length));
  const next = pool[index];
  seen.add(next.path);
  try {
    sessionStorage.setItem(seenRandomToolsKey, JSON.stringify([...seen]));
  }
  catch {
    // Random selection still works when this browser blocks session storage.
  }

  isDiceRolling.value = true;
  if (diceAnimationTimer) {
    clearTimeout(diceAnimationTimer);
  }
  diceAnimationTimer = setTimeout(() => {
    isDiceRolling.value = false;
  }, 260);
  router.push(next.path);
}

onMounted(() => {
  void session.refresh();
  void fetchMostUsedToolPaths(toolStore.tools).then((paths) => {
    mostUsedPaths.value = paths;
  });
});
onBeforeUnmount(() => {
  if (diceAnimationTimer) {
    clearTimeout(diceAnimationTimer);
  }
});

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
  return [...map.entries()].flatMap(([id, items]) => {
    return [{ category: categoryById(id as CategoryId), items }];
  });
});

// A link fading out is still in the DOM: take it out of pointer, keyboard and screen-reader reach.
function makeInert(el: Element) {
  el.setAttribute('inert', '');
}

function subOf(tool:{ path: string; category: string; rawCategory?: string }) {
  return subLabel(classifyTool(tool).subcategory);
}
</script>

<template>
  <div class="console">
    <h1>{{ t('home.discovery.title') }}</h1>

    <div class="field">
      <IconSearch class="search-icon" />
      <input
        ref="input"
        v-model="query"
        type="text"
        :placeholder="t('home.discovery.searchPlaceholder')"
        :aria-label="t('home.discovery.searchLabel')"
        role="combobox"
        aria-autocomplete="list"
        aria-controls="home-search-results"
        :aria-expanded="Boolean(results.length)"
        :aria-activedescendant="results.length ? `home-search-result-${activeIndex}` : undefined"
        @keydown="onKeydown"
      >
      <span class="chip">Ctrl K</span>
    </div>

    <TransitionGroup v-if="(categoryMode || query) && results.length" id="home-search-results" name="vk-list" @before-leave="makeInert" tag="div" class="results" role="listbox">
      <router-link
        v-for="(r, i) in results"
        :key="r.key"
        :id="`home-search-result-${i}`"
        :to="r.to"
        class="result-link"
        tabindex="-1"
        role="option"
        :aria-selected="i === activeIndex"
        @mouseenter="activeIndex = i"
      >
        <ToolRow v-if="r.tool" :tool="r.tool" :active="i === activeIndex" />
        <div v-else-if="r.category" class="cat-row" :class="{ active: i === activeIndex }">
          <CategoryIcon :category="r.category.id" :size="34" :solid="i === activeIndex" />
          <span class="cat-name">{{ categoryLabel(r.category.id) }}</span>
          <span v-if="i === activeIndex" class="vk-enter">Enter</span>
        </div>
      </router-link>
    </TransitionGroup>
    <p v-if="query.trim() && !toolResults.length && !categoryMode" class="empty search-empty" role="status">
      <strong>{{ t('home.discovery.noResults') }}</strong>
      <span>{{ t('home.discovery.searchHint') }}</span>
    </p>

    <div class="discovery-actions">
      <button
        type="button"
        class="dice-button"
        :class="{ rolling: isDiceRolling }"
        :aria-label="t('home.discovery.randomTools')"
        data-test="random-tool"
        @click="rollRandomTool"
      >
        <IconDice class="dice-icon" aria-hidden="true" />
        <span>{{ t('home.discovery.randomTools') }}</span>
      </button>
    </div>

    <template v-if="favoriteTools.length">
      <h2>{{ t('home.discovery.favoritesTitle') }}</h2>
      <TransitionGroup name="vk-list" @before-leave="makeInert" tag="div" class="favorites">
        <router-link v-for="tool in favoriteTools" :key="tool.path" :to="tool.path" class="card">
          <CategoryIcon :category="classifyTool(tool).category" :size="30" solid />
          <div class="card-text">
            <div class="card-name">{{ tool.name }}</div>
            <div class="card-sub">{{ subOf(tool) }}</div>
          </div>
        </router-link>
      </TransitionGroup>
    </template>

    <div class="section-heading">
      <h2>{{ t('home.discovery.recentTitle') }}</h2>
      <button
        v-if="recentTools.length"
        type="button"
        class="clear-recent-button"
        data-test="clear-recents"
        @click="recentStore.clearRecent()"
      >
        {{ t('home.discovery.clearRecent') }}
      </button>
    </div>
    <TransitionGroup v-if="groups.length" name="vk-list" @before-leave="makeInert" tag="div" class="groups" data-test="recent-tools">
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
    </TransitionGroup>
    <p v-else class="empty">{{ t('home.discovery.emptyRecent') }}</p>

    <section v-if="mostUsedTools.length" class="most-used" data-test="most-used">
      <h2>{{ t('home.discovery.mostUsedTitle') }}</h2>
      <div class="most-used-list">
        <router-link v-for="tool in mostUsedTools" :key="tool.path" :to="tool.path" class="card">
          <CategoryIcon :category="classifyTool(tool).category" :size="30" solid />
          <div class="card-text">
            <div class="card-name">{{ tool.name }}</div>
            <div class="card-sub">{{ subOf(tool) }}</div>
          </div>
        </router-link>
      </div>
    </section>

    <template v-if="showcaseApps.length">
      <h2>{{ t('home.discovery.showcaseTitle') }}</h2>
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

    <DownloadButton :label="t('home.discovery.downloadAll', { count: nativeCount })" :tools="toolStore.tools" zip-name="virki-os-ferramentas.zip" />

    <div class="shortcuts">
      <span><kbd>Ctrl K</kbd> {{ t('home.discovery.shortcutSearch') }}</span>
      <span><kbd>/</kbd> {{ t('home.discovery.shortcutCategories') }}</span>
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
.results { position: relative; margin-top: 8px; padding: 6px; background: var(--vk-surface); border: 1px solid var(--vk-border); border-radius: 12px; }
.result-link { display: block; text-decoration: none; }
.cat-row { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 10px; color: var(--vk-text); }
.cat-row.active { background: var(--vk-surface-active); }
.cat-name { flex: 1; font-size: 15px; font-weight: 500; }
.favorites { position: relative; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; }
.favorites .card, .groups .card { transition: transform var(--vk-motion-fast) var(--vk-motion-ease-out), background-color var(--vk-motion-fast) var(--vk-motion-ease-out); }
@media (hover: hover) { .favorites .card:hover, .groups .card:hover { background: var(--vk-surface-active); transform: translateY(-1px); } }
@media (max-width: 900px) { .favorites { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.groups { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
@media (max-width: 900px) { .groups { grid-template-columns: 1fr; } }
.group { padding: 12px; border: 1px solid; border-radius: 14px; display: flex; flex-direction: column; gap: 8px; }
.group-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
.card { display: flex; align-items: center; gap: 10px; padding: 8px; background: var(--vk-surface); border-radius: 10px; text-decoration: none; color: var(--vk-text); }
.card-text { min-width: 0; }
.card-name { overflow-wrap: anywhere; font-size: 14px; font-weight: 500; }
.card-sub { font-size: 12px; color: var(--vk-text-2); }
.empty { color: var(--vk-text-2); }
.search-empty { display: flex; flex-direction: column; gap: 4px; padding: 14px 8px; }
.discovery-actions { display: flex; gap: 10px; margin-top: 14px; }
.dice-button { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; padding: 10px 14px; border: 1px solid var(--vk-border); border-radius: 11px; color: var(--vk-text); background: var(--vk-surface); font: inherit; cursor: pointer; transition: background-color var(--vk-motion-fast) var(--vk-motion-ease-out), border-color var(--vk-motion-fast) var(--vk-motion-ease-out), transform var(--vk-motion-fast) var(--vk-motion-ease-out); }
.dice-button:hover { background: var(--vk-surface-active); border-color: var(--vk-brand); transform: translateY(-1px); }
.dice-button:focus-visible { outline: 3px solid color-mix(in srgb, var(--vk-brand) 65%, transparent); outline-offset: 2px; }
.dice-icon { width: 20px; height: 20px; color: var(--vk-brand); }
.dice-button.rolling .dice-icon { animation: dice-roll 240ms var(--vk-motion-ease-out); }
@keyframes dice-roll { 0% { transform: rotate(0) scale(1); } 42% { transform: rotate(135deg) scale(1.08); } 72% { transform: rotate(285deg) scale(.98); } 100% { transform: rotate(360deg) scale(1); } }
@media (prefers-reduced-motion: reduce) { .dice-button { transition: none; } .dice-button.rolling .dice-icon { animation: none; } }
.showcase { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.showcase-card { border: 1px dashed var(--vk-border); }
.showcase-card .card-sub { white-space: normal; }
.showcase-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 30px; height: 30px; border-radius: 8px; color: var(--vk-brand); background: color-mix(in srgb, var(--vk-brand) 16%, transparent); }
.section-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 32px 0 12px; }
.section-heading h2 { margin: 0; }
.clear-recent-button { border: 0; padding: 7px 10px; border-radius: 8px; background: transparent; color: var(--vk-text-2); font: inherit; font-size: 13px; cursor: pointer; }
.clear-recent-button:hover { color: var(--vk-text); background: var(--vk-surface-active); }
.clear-recent-button:focus-visible { outline: 3px solid color-mix(in srgb, var(--vk-brand) 65%, transparent); outline-offset: 2px; }
.most-used { margin-top: 32px; }
.most-used h2 { margin-top: 0; }
.most-used-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.shortcuts { display: flex; gap: 20px; margin-top: 32px; font-size: 12px; color: var(--vk-text-2); }
.shortcuts kbd { margin-right: 6px; }
@media (max-width: 600px) { .chip, .shortcuts { display: none; } input { font-size: 16px; } }
</style>
