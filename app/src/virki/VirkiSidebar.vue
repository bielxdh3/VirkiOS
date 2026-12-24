<script setup lang="ts">
import LayoutGrid from '~icons/tabler/layout-grid';
import Settings from '~icons/tabler/settings';
import ShieldCheck from '~icons/tabler/shield-check';
import { RouterLink, useRoute } from 'vue-router';
import CategoryIcon from './CategoryIcon.vue';
import logoUrl from './logo.svg?url';
import { CATEGORIES, classifyTool, groupByTaxonomy, slugify } from './taxonomy';
import { useTaxonomyLabels } from './taxonomy-labels';
import { useStyleStore } from '@/stores/style.store';
import { useToolStore } from '@/tools/tools.store';
import { makeInert } from './inert';

const { t } = useI18n();
const { categoryLabel, subLabel } = useTaxonomyLabels();
const route = useRoute();
const styleStore = useStyleStore();
const toolStore = useToolStore();

const groups = computed(() => groupByTaxonomy(toolStore.tools.map((tool) => ({ path: tool.path, category: tool.rawCategory ?? tool.category }))));
const total = computed(() => toolStore.tools.length);

const entries = computed(() =>
  CATEGORIES.flatMap((category) => {
    const subs = groups.value.get(category.id);
    if (!subs) {
      return [];
    }
    const subcategories = [...subs.entries()].map(([name, list]) => ({ name, slug: slugify(name), count: list.length }));
    return [{ ...category, count: subcategories.reduce((n, s) => n + s.count, 0), subcategories }];
  }),
);

// On a tool route, open its category and mark its subcategory (route.meta holds the untranslated tool config).
const toolClassified = computed(() =>
  route.meta.isTool
    ? classifyTool({ path: route.path, category: String(route.meta.category ?? ''), rawCategory: route.meta.rawCategory as string | undefined })
    : undefined,
);
const isCategoryRoute = computed(() => route.path.startsWith('/c/'));
const activeCategory = computed(() => (isCategoryRoute.value ? (route.params.category as string) : toolClassified.value?.category));
const activeSub = computed(() =>
  isCategoryRoute.value ? (route.params.sub as string | undefined) : toolClassified.value ? slugify(toolClassified.value.subcategory) : undefined,
);
const categoryIsCurrent = (id: string) => isCategoryRoute.value && activeCategory.value === id && !activeSub.value;
const isHome = computed(() => route.path === '/');
</script>

<template>
  <nav class="vk-sidebar" :aria-label="t('toolPage.categories')">
    <RouterLink to="/" class="logo">
      <img :src="logoUrl" alt="Virki OS" aria-label="Virki OS" width="140" height="37">
    </RouterLink>

    <div class="items">
      <RouterLink to="/" class="item" active-class="" exact-active-class="" :class="{ active: isHome }" :aria-current="isHome ? 'page' : undefined">
        <span class="tile all"><LayoutGrid /></span>
        <span class="label">Tudo</span>
        <span class="count">{{ total }}</span>
      </RouterLink>

      <template v-for="category in entries" :key="category.id">
        <RouterLink
          :to="`/c/${category.id}`"
          class="item"
          :class="{ active: categoryIsCurrent(category.id) }"
          :aria-current="categoryIsCurrent(category.id) ? 'page' : undefined"
        >
          <CategoryIcon :category="category.id" :size="26" />
          <span class="label">{{ categoryLabel(category.id) }}</span>
          <span class="count">{{ category.count }}</span>
        </RouterLink>

        <Transition name="vk-fade" @before-leave="makeInert">
          <div
            v-if="activeCategory === category.id"
            :key="category.id"
            class="subitems"
            :style="{ '--cat': category.color }"
          >
            <RouterLink
              v-for="sub in category.subcategories"
              :key="sub.slug"
              :to="`/c/${category.id}/${sub.slug}`"
              class="subitem"
              :class="{ active: activeSub === sub.slug }"
              :aria-current="activeSub === sub.slug ? 'page' : undefined"
            >
              <span class="label">{{ subLabel(sub.name) }}</span>
              <span class="count">{{ sub.count }}</span>
            </RouterLink>
          </div>
        </Transition>
      </template>
    </div>

    <button type="button" class="prefs-item" data-test="sidebar-prefs" @click="styleStore.isPrefsOpen = true">
      <span class="tile all"><Settings /></span>
      <span class="label">{{ t('prefs.open') }}</span>
    </button>

    <div class="footer">
      <span class="pill">
        <ShieldCheck class="shield" />
        Tudo roda no seu navegador
      </span>
    </div>
  </nav>
</template>

<style scoped>
@media (max-width: 900px) {
  .vk-sidebar {
    --vk-sidebar-width: 100%;
  }
}

.vk-sidebar {
  display: flex;
  flex-direction: column;
  width: var(--vk-sidebar-width, 248px);
  min-height: 100%;
  background: var(--vk-sidebar);
  color: var(--vk-text);
  font-family: var(--vk-font);
  padding: 16px 10px;
  box-sizing: border-box;
}

.logo {
  display: block;
  padding: 4px 8px 18px;
}

.items {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}

.item,
.subitem {
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  color: var(--vk-text);
  border-radius: 8px;
}

.item {
  padding: 5px 8px;
  min-height: 44px;
  transition: background-color var(--vk-motion-fast) var(--vk-motion-ease-out);
}

.item:hover {
  background: var(--vk-surface);
}

.item.active {
  background: var(--vk-surface-active);
}

.tile.all {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  flex: none;
  background: color-mix(in srgb, var(--vk-text-2) 16%, transparent);
  color: var(--vk-text-2);
}

.label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.count {
  font-family: var(--vk-font-mono);
  font-size: 12px;
  color: var(--vk-text-2);
  margin-left: auto;
}

.subitems {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin: 2px 0 6px 21px;
  padding-left: 8px;
  border-left: 2px solid color-mix(in srgb, var(--cat) 35%, transparent);
}

.subitem {
  padding: 4px 8px;
  min-height: 40px;
  font-size: 13px;
  color: var(--vk-text-2);
}

.subitem:hover {
  color: var(--vk-text);
}

.subitem.active {
  color: var(--cat);
  background: color-mix(in srgb, var(--cat) 12%, transparent);
}

.prefs-item {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 8px 0 0;
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--vk-text-2);
  font: inherit;
  cursor: pointer;
  text-align: left;
}

.prefs-item:hover {
  background: var(--vk-surface);
  color: var(--vk-text);
}

.prefs-item:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 2px;
}

.footer {
  padding: 16px 4px 0;
}

.pill {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 999px;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  color: var(--vk-text-2);
  font-size: 12px;
}

.shield {
  color: var(--vk-brand-text);
  flex: none;
}
</style>
