<script setup lang="ts">
import World from '~icons/tabler/world';
import { useThemeVars } from 'naive-ui';
import FavoriteButton from './FavoriteButton.vue';
import type { Tool } from '@/tools/tools.types';

const props = defineProps<{ tool: Tool & { category: string } }>();
const { tool } = toRefs(props);
const theme = useThemeVars();
</script>

<template>
  <router-link :to="tool.path" class="it-tool-link decoration-none">
    <c-card class="tool-card h-full">
      <div flex items-center justify-between>
        <n-icon class="text-neutral-400 dark:text-neutral-600" size="40" :component="tool.icon" />

        <div flex items-center gap-8px>
          <div
            v-if="tool.isNew"
            class="rounded-full px-8px py-3px text-xs text-white dark:text-neutral-800"
            :style="{
              'background-color': theme.primaryColor,
            }"
          >
            {{ $t('toolCard.new') }}
          </div>

          <FavoriteButton :tool="tool" />
        </div>
      </div>

      <div class="truncat my-5px text-lg text-black dark:text-white">
        {{ tool.name }}
        <World v-if="tool.externAccessDescription" class="tool-privacy-icon" />
      </div>

      <div class="line-clamp-2 text-neutral-500 dark:text-neutral-400">
        {{ tool.description }}
      </div>
    </c-card>
  </router-link>
</template>

<style lang="css" scoped>
.tool-privacy-icon {
  display: inline-block;
  height: 0.9em;
}

.it-tool-link :deep(.tool-card) {
  transition: transform var(--vk-motion-fast) var(--vk-motion-ease-out), border-color var(--vk-motion-fast) var(--vk-motion-ease-out);
}

@media (hover: hover) {
  .it-tool-link:hover :deep(.tool-card) {
    border-color: var(--vk-brand);
    transform: translateY(-1px);
  }
}

.it-tool-link:active :deep(.tool-card) {
  transform: scale(0.995);
}
</style>
