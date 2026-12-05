<script setup lang="ts">
import ToolRow from './ToolRow.vue';
import { CATEGORIES, classify, slugify } from './taxonomy';
import { useToolStore } from '@/tools/tools.store';

const route = useRoute();
const toolStore = useToolStore();

const items = computed(() =>
  toolStore.tools.filter((tool) => {
    const { category, subcategory } = classify({ path: tool.path, category: tool.rawCategory ?? tool.category });
    const sub = route.params.sub as string | undefined;
    return category === route.params.category && (!sub || slugify(subcategory) === sub);
  }),
);
const known = computed(() => CATEGORIES.some((c) => c.id === route.params.category));
const title = computed(() => CATEGORIES.find((c) => c.id === route.params.category)?.label ?? '');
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
  </div>
</template>

<style scoped>
.category-page { max-width: 820px; margin: 0 auto; padding: 40px 24px; }
h1 { font-size: 26px; font-weight: 700; margin: 0 0 16px; color: var(--vk-text); }
.row-link { display: block; text-decoration: none; }
</style>
