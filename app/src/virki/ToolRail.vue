<script setup lang="ts">
import { useRoute } from 'vue-router';
import Home2 from '~icons/tabler/home-2';
import Menu2 from '~icons/tabler/menu-2';
import Search from '~icons/tabler/search';
import Settings from '~icons/tabler/settings';
import CategoryIcon from './CategoryIcon.vue';
import { CATEGORIES, categoryById, classifyTool, groupByTaxonomy, slugify } from './taxonomy';
import { useToolStore } from '@/tools/tools.store';

withDefaults(defineProps<{ phone?: boolean }>(), { phone: false });
const emit = defineEmits<{ (e: 'prefs'): void }>();

const route = useRoute();
const toolStore = useToolStore();
const open = ref(false);

const classified = computed(() =>
  classifyTool({ path: route.path, category: String(route.meta.category ?? ''), rawCategory: route.meta.rawCategory as string | undefined }),
);
const activeCategory = computed(() => classified.value.category);
const activeSub = computed(() => slugify(classified.value.subcategory));

const groups = computed(() => groupByTaxonomy(toolStore.tools.map((tool) => ({ path: tool.path, category: tool.rawCategory ?? tool.category }))));
const categories = computed(() => CATEGORIES.filter((category) => groups.value.has(category.id)));
const subs = computed(() => [...(groups.value.get(activeCategory.value)?.keys() ?? [])].map((name) => ({ name, slug: slugify(name) })));
const currentCategory = computed(() => categoryById(activeCategory.value));

function openSearch() {
  open.value = false;
  window.dispatchEvent(new CustomEvent('vk:open-search'));
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    open.value = false;
  }
}
onMounted(() => document.addEventListener('keydown', onKey));
onUnmounted(() => document.removeEventListener('keydown', onKey));
watch(() => route.path, () => (open.value = false));
</script>

<template>
  <div v-if="!phone" class="rail-space" aria-hidden="true" />
  <div v-if="open && !phone" class="rail-scrim" data-test="rail-scrim" @click="open = false" />
  <nav class="vk-rail" :class="{ open: open && !phone, phone }" aria-label="Categorias">
    <button v-if="!phone" type="button" class="it" data-test="rail-toggle" aria-label="Menu" :aria-expanded="open" @click="open = !open">
      <span class="ic"><Menu2 /></span>
      <span class="lab">Menu</span>
    </button>

    <RouterLink to="/" class="it">
      <span class="ic"><Home2 /></span>
      <span class="lab">Início</span>
    </RouterLink>
    <button type="button" class="it" @click="openSearch">
      <span class="ic"><Search /></span>
      <span class="lab">Buscar ferramenta</span>
    </button>

    <template v-if="phone">
      <RouterLink :to="`/c/${currentCategory.id}`" class="it on" aria-current="page">
        <span class="ic"><CategoryIcon :category="currentCategory.id" :size="26" /></span>
        <span class="lab">{{ currentCategory.label }}</span>
      </RouterLink>
    </template>
    <template v-else>
      <template v-for="category in categories" :key="category.id">
        <RouterLink
          :to="`/c/${category.id}`"
          class="it"
          :class="{ on: activeCategory === category.id }"
          :aria-current="activeCategory === category.id ? 'page' : undefined"
        >
          <span class="ic"><CategoryIcon :category="category.id" :size="26" /></span>
          <span class="lab">{{ category.label }}</span>
        </RouterLink>
        <template v-if="open && activeCategory === category.id">
          <RouterLink
            v-for="sub in subs"
            :key="sub.slug"
            :to="`/c/${category.id}/${sub.slug}`"
            class="it sub"
            :class="{ on: activeSub === sub.slug }"
          >
            {{ sub.name }}
          </RouterLink>
        </template>
      </template>
    </template>

    <div class="spc" />
    <button type="button" class="it prefs" data-test="rail-prefs" @click="emit('prefs')">
      <span class="ic"><Settings /></span>
      <span class="lab">Preferências</span>
    </button>
  </nav>
</template>

<style scoped>
.rail-space { width: 60px; flex-shrink: 0; }
.rail-scrim { position: fixed; inset: 0; z-index: 39; }

.vk-rail {
  position: fixed;
  left: 0;
  top: 0;
  bottom: 0;
  z-index: 40;
  width: 60px;
  display: flex;
  flex-direction: column;
  padding-top: 8px;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--vk-sidebar);
  border-right: 1px solid var(--vk-border);
  transition: width 0.25s var(--vk-ease), box-shadow 0.25s;
  font-family: var(--vk-font);
}
.vk-rail.open { width: 248px; box-shadow: 14px 0 34px rgba(0, 0, 0, 0.4); }

.it {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
  width: calc(100% - 12px);
  height: 42px;
  margin: 1px 6px;
  padding: 0 0 0 11px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--vk-text-2);
  font-size: 13px;
  font-family: inherit;
  text-align: left;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}
.it:hover { background: var(--vk-surface-active); color: var(--vk-text); }
.it.on { color: var(--vk-brand); background: rgba(79, 168, 255, 0.08); }
.it:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: 2px; }
.ic { width: 26px; font-size: 20px; flex-shrink: 0; display: inline-flex; justify-content: center; }
.lab { opacity: 0; transition: opacity 0.15s; }
.open .lab { opacity: 1; }
.sub { display: none; height: 34px; padding-left: 51px; font-size: 12.5px; }
.open .sub { display: flex; }
.spc { flex: 1; }
.prefs { margin-bottom: 0; position: sticky; bottom: 0; padding-bottom: 10px; height: 52px; background: var(--vk-sidebar); box-shadow: 0 -6px 8px var(--vk-sidebar); }

.vk-rail.phone {
  top: auto;
  right: 0;
  width: 100%;
  height: 56px;
  flex-direction: row;
  align-items: center;
  padding: 0 4px;
  overflow: hidden;
  border-right: 0;
  border-top: 1px solid var(--vk-border);
  box-shadow: none;
}
.phone .it { flex: 1; width: auto; margin: 0 1px; padding: 0; justify-content: center; height: 44px; min-width: 0; }
.phone .lab, .phone .spc { display: none; }
</style>
