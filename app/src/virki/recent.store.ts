import { useStorage } from '@vueuse/core';
import { defineStore } from 'pinia';
import { computed } from 'vue';
import { useToolStore } from '@/tools/tools.store';
import type { ToolWithCategory } from '@/tools/tools.types';
import { migratePath } from './omni/migrated';

const MAX_RECENT = 8;

export const useRecentTools = defineStore('virkiRecentTools', () => {
  const toolStore = useToolStore();
  const recentPaths = useStorage<string[]>('virkiRecentTools', [], undefined, {
    flush: 'sync',
    serializer: {
      read: (raw) => {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed)
            ? [...new Set(parsed.filter((p): p is string => typeof p === 'string').map(migratePath))]
            : [];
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

  function clearRecent() {
    recentPaths.value = [];
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('virkiRecentTools');
      }
    }
    catch {
      // The in-memory list is still cleared when browser storage is unavailable.
    }
  }

  const recentTools = computed<ToolWithCategory[]>(() =>
    recentPaths.value
      .map((path) => toolStore.tools.find((tool) => tool.path === path))
      .filter((tool): tool is ToolWithCategory => Boolean(tool)),
  );

  return { recentPaths, recordVisit, clearRecent, recentTools };
});
