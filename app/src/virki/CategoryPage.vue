<script setup lang="ts">
// Placeholder: replaced by the real category page in Task 5.
import { useToolStore } from '@/tools/tools.store';
import { classify, slugify } from './taxonomy';

const route = useRoute();
const toolStore = useToolStore();

const items = computed(() =>
  toolStore.tools.filter((tool) => {
    const { category, subcategory } = classify({ path: tool.path, category: tool.rawCategory ?? tool.category });
    const sub = route.params.sub as string | undefined;
    return category === route.params.category && (!sub || slugify(subcategory) === sub);
  }),
);
</script>

<template>
  <ul>
    <li v-for="tool in items" :key="tool.path">
      {{ tool.name }}
    </li>
  </ul>
</template>
