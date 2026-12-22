<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import ToolRow from './ToolRow.vue';
import DownloadButton from './download/DownloadButton.vue';
import { CATEGORIES, type CategoryId, classifyTool, slugify } from './taxonomy';
import { useTaxonomyLabels } from './taxonomy-labels';
import { useToolStore } from '@/tools/tools.store';

const route = useRoute();
const { categoryLabel } = useTaxonomyLabels();
const toolStore = useToolStore();

const items = computed(() =>
  toolStore.tools.filter((tool) => {
    const { category, subcategory } = classifyTool(tool);
    const sub = route.params.sub as string | undefined;
    return category === route.params.category && (!sub || slugify(subcategory) === sub);
  }),
);
const nativeCount = computed(() => items.value.filter((tool) => !(tool as { externalUrl?: string }).externalUrl).length);
const zipName = computed(() => `${[route.params.category, route.params.sub].filter(Boolean).join('-')}.zip`);
const known = computed(() => CATEGORIES.some((c) => c.id === route.params.category));
const title = computed(() => known.value ? categoryLabel(route.params.category as CategoryId) : '');
const { t } = useI18n();
</script>

<template>
  <div class="category-page">
    <template v-if="!known">
      <h1>Categoria não encontrada</h1>
      <router-link to="/">Voltar ao início</router-link>
    </template>
    <h1 v-else>{{ title }}</h1>
    <router-link v-for="tool in items" :key="tool.path" :to="tool.path" class="row-link">
      <ToolRow :tool="tool" />
    </router-link>
    <DownloadButton
      v-if="known && items.length"
      :label="t('virkiDownload.button.category', { name: title, count: nativeCount })"
      :tools="items"
      :zip-name="zipName"
    />
  </div>
</template>

<style scoped>
.category-page { max-width: 820px; margin: 0 auto; padding: 40px 24px; }
h1 { font-size: 26px; font-weight: 700; margin: 0 0 16px; color: var(--vk-text); }
.row-link { display: block; text-decoration: none; }
</style>
