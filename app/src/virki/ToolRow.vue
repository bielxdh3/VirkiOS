<script setup lang="ts">
import CategoryIcon from './CategoryIcon.vue';
import { classifyTool } from './taxonomy';
import { useTaxonomyLabels } from './taxonomy-labels';

const props = defineProps<{
  tool: { name: string; path: string; category: string; rawCategory?: string; description?: string }
  active?: boolean
}>();

const { categoryLabel, subLabel } = useTaxonomyLabels();
const classified = computed(() => classifyTool(props.tool));
const meta = computed(() => {
  const label = categoryLabel(classified.value.category);
  return [label, subLabel(classified.value.subcategory), props.tool.description].filter(Boolean).join(' · ');
});
</script>

<template>
  <div class="tool-row" :class="{ active }">
    <CategoryIcon :category="classified.category" :size="34" :solid="active" />
    <div class="text">
      <div class="name">{{ tool.name }}</div>
      <div class="meta">{{ meta }}</div>
    </div>
    <span v-if="active" class="vk-enter">Enter</span>
  </div>
</template>

<style scoped>
.tool-row { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 10px; color: var(--vk-text); }
.tool-row.active { background: var(--vk-surface-active); }
.text { flex: 1; min-width: 0; }
.name { font-size: 15px; font-weight: 500; }
.meta { font-size: 12px; color: var(--vk-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
