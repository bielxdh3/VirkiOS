<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Home2 from '~icons/tabler/home-2';
import Menu2 from '~icons/tabler/menu-2';
import Search from '~icons/tabler/search';
import Settings from '~icons/tabler/settings';
import CategoryIcon from './CategoryIcon.vue';
import { CATEGORIES, categoryById, classifyTool, groupByTaxonomy, slugify } from './taxonomy';
import { useTaxonomyLabels } from './taxonomy-labels';
import { useToolStore } from '@/tools/tools.store';
import { makeInert } from './inert';

const props = withDefaults(defineProps<{ phone?: boolean }>(), { phone: false });
const emit = defineEmits<{ (e: 'prefs'): void }>();

const { t } = useI18n();
const { categoryLabel, subLabel } = useTaxonomyLabels();
const route = useRoute();
const navRef = ref<HTMLElement>();
const toggleRef = ref<HTMLButtonElement>();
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

// Opening moves focus into the overlay (the current category); closing by keyboard or scrim gives it back to the toggle.
async function setOpen(value: boolean, returnFocus = true) {
  open.value = value;
  await nextTick();
  if (value) {
    (navRef.value?.querySelector<HTMLElement>('.it.on') ?? navRef.value?.querySelector<HTMLElement>('.it:not([data-test="rail-toggle"])'))?.focus();
  }
  else if (returnFocus) {
    toggleRef.value?.focus();
  }
}

function openSearch() {
  open.value = false;
  window.dispatchEvent(new CustomEvent('vk:open-search'));
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    setOpen(false);
  }
}
onMounted(() => document.addEventListener('keydown', onKey));
onUnmounted(() => document.removeEventListener('keydown', onKey));
watch(() => route.path, () => (open.value = false));

// Tells the toasts where the free space starts (see VkToasts.vue).
watch(
  [open, () => props.phone],
  ([isOpen, isPhone]) => {
    const root = document.documentElement.style;
    root.setProperty('--vk-toast-left', isPhone ? '16px' : isOpen ? '264px' : '76px');
    root.setProperty('--vk-toast-bottom', isPhone ? '68px' : '20px');
  },
  { immediate: true },
);
onUnmounted(() => {
  document.documentElement.style.removeProperty('--vk-toast-left');
  document.documentElement.style.removeProperty('--vk-toast-bottom');
});
</script>

<template>
  <div v-if="!phone" class="rail-space" aria-hidden="true" />
  <div v-if="open && !phone" class="rail-scrim" data-test="rail-scrim" @click="setOpen(false)" />
  <nav ref="navRef" class="vk-rail" :class="{ open: open && !phone, phone }" :aria-label="t('toolPage.categories')">
    <n-tooltip v-if="!phone" placement="right" :disabled="open">
      <template #trigger>
        <button ref="toggleRef" type="button" class="it" data-test="rail-toggle" :aria-label="t('toolPage.menu')" :aria-expanded="open" @click="setOpen(!open, false)">
          <span class="ic"><Menu2 /></span>
          <span class="lab">{{ t('toolPage.menu') }}</span>
        </button>
      </template>
      {{ t('toolPage.menu') }}
    </n-tooltip>

    <n-tooltip placement="right" :disabled="open || phone">
      <template #trigger>
        <RouterLink to="/" class="it" :aria-label="t('toolPage.home')">
          <span class="ic"><Home2 /></span>
          <span class="lab">{{ t('toolPage.home') }}</span>
        </RouterLink>
      </template>
      {{ t('toolPage.home') }}
    </n-tooltip>
    <n-tooltip placement="right" :disabled="open || phone">
      <template #trigger>
        <button type="button" class="it" :aria-label="t('toolPage.search')" @click="openSearch">
          <span class="ic"><Search /></span>
          <span class="lab">{{ t('toolPage.search') }}</span>
        </button>
      </template>
      {{ t('toolPage.search') }}
    </n-tooltip>

    <template v-if="phone">
      <RouterLink :to="`/c/${currentCategory.id}`" class="it on" :aria-label="categoryLabel(currentCategory.id)" aria-current="page">
        <span class="ic"><CategoryIcon :category="currentCategory.id" :size="26" /></span>
        <span class="lab">{{ categoryLabel(currentCategory.id) }}</span>
      </RouterLink>
    </template>
    <template v-else>
      <template v-for="category in categories" :key="category.id">
        <n-tooltip placement="right" :disabled="open">
          <template #trigger>
            <RouterLink
              :to="`/c/${category.id}`"
              class="it"
              :class="{ on: activeCategory === category.id }"
              :aria-label="categoryLabel(category.id)"
              :aria-current="activeCategory === category.id ? 'page' : undefined"
            >
              <span class="ic"><CategoryIcon :category="category.id" :size="26" /></span>
              <span class="lab">{{ categoryLabel(category.id) }}</span>
            </RouterLink>
          </template>
          {{ categoryLabel(category.id) }}
        </n-tooltip>
        <Transition name="vk-fade" @before-leave="makeInert">
          <div v-if="open && activeCategory === category.id" :key="category.id" class="rail-subs">
            <RouterLink
              v-for="sub in subs"
              :key="sub.slug"
              :to="`/c/${category.id}/${sub.slug}`"
              class="it sub"
              :class="{ on: activeSub === sub.slug }"
            >
              {{ subLabel(sub.name) }}
            </RouterLink>
          </div>
        </Transition>
      </template>
    </template>

    <div class="spc" />
    <n-tooltip placement="right" :disabled="open || phone">
      <template #trigger>
        <button type="button" class="it prefs" data-test="rail-prefs" :aria-label="t('prefs.open')" @click="emit('prefs')">
          <span class="ic"><Settings /></span>
          <span class="lab">{{ t('prefs.open') }}</span>
        </button>
      </template>
      {{ t('prefs.open') }}
    </n-tooltip>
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
  transition: width var(--vk-motion-enter) var(--vk-motion-ease-out), box-shadow var(--vk-motion-enter) var(--vk-motion-ease-out);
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
.it { transition: background-color var(--vk-motion-fast) var(--vk-motion-ease-out), color var(--vk-motion-fast) var(--vk-motion-ease-out); }
.it:hover { background: var(--vk-surface-active); color: var(--vk-text); }
.it.on { color: var(--vk-brand-text); background: rgba(79, 168, 255, 0.08); }
.it:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: 2px; }
.ic { width: 26px; font-size: 20px; flex-shrink: 0; display: inline-flex; justify-content: center; }
.lab { opacity: 0; transition: opacity var(--vk-motion-fast) var(--vk-motion-ease-out); }
.open .lab { opacity: 1; }
.rail-subs { display: flex; flex-direction: column; }
.sub { height: 34px; padding-left: 51px; font-size: 12.5px; }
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
.phone .prefs { position: static; height: 44px; box-shadow: none; padding-bottom: 0; }
</style>
