import { useStorage } from '@vueuse/core';
import { defineStore } from 'pinia';
import { computed } from 'vue';
import { useToolStore } from '@/tools/tools.store';
import type { ToolWithCategory } from '@/tools/tools.types';

const MAX_RECENT = 12;

export const useRecentTools = defineStore('virkiRecentTools', () => {
  const toolStore = useToolStore();
  const recentPaths = useStorage<string[]>('virkiRecentTools', [], undefined, {
    flush: 'sync',
    serializer: {
      read: (raw) => {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed.filter((p) => typeof p === 'string') : [];
        } catch {
          return [];
        }
      },
      write: (value) => JSON.stringify(value),
    },
  });

  function recordVisit(path: string) {
    recentPaths.value = [path, ...recentPaths.value.filter((p) => p !== path)].slice(0, MAX_RECENT);
  }

  const recentTools = computed<ToolWithCategory[]>(() =>
    recentPaths.value
      .map((path) => toolStore.tools.find((tool) => tool.path === path))
      .filter((tool): tool is ToolWithCategory => Boolean(tool)),
  );

  return { recentPaths, recordVisit, recentTools };
});
