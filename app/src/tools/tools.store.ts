import { type MaybeRef, get } from '@vueuse/core';
import { defineStore } from 'pinia';
import type { Ref } from 'vue';
import * as _ from 'es-toolkit/compat';
import type { Tool, ToolCategory, ToolWithCategory } from './tools.types';
import { tools as allTools } from './index';
import { useITStorage } from '@/composable/queryParams';
import { migratePath } from '@/virki/omni/migrated';

import { translate as t } from '@/plugins/i18n.plugin';

export const useToolStore = defineStore('tools', () => {
  const favoriteToolsName = useITStorage('favoriteToolsName', []) as Ref<string[]>;

  const tools = computed<ToolWithCategory[]>(() =>
    allTools.map((tool) => {
      const toolI18nKey = tool.path.replace(/\//g, '');
      const category = tool.category || 'Development';

      return {
        ...tool,
        path: tool.path,
        name: t(`tools.${toolI18nKey}.title`, tool.name),
        description: t(`tools.${toolI18nKey}.description`, tool.description),
        rawCategory: category,
        category: t(`tools.categories.${category.toLowerCase()}`, category),
      };
    }),
  );

  const toolsByCategory = computed<ToolCategory[]>(() => {
    const orderedTools = _.orderBy(tools.value, ['category', 'name'], ['asc', 'asc']);
    return Object.entries(_.groupBy(orderedTools, (tool) => tool.category)).map(([name, components]) => ({
      name,
      components,
    }));
  });

  const favoriteTools = computed(() => {
    const found = favoriteToolsName.value
      .map(migratePath)
      .map((favoriteName) => tools.value.find(({ name, path }) => name === favoriteName || path === favoriteName))
      .filter(Boolean) as ToolWithCategory[]; // cast because .filter(Boolean) does not remove undefined from type
    // Two saved entries can resolve to one tool (old and new address, or two old ones merged into one).
    return [...new Set(found)];
  });

  return {
    tools,
    favoriteTools,
    toolsByCategory,
    favoriteToolsName,
    newTools: computed(() => tools.value.filter(({ isNew }) => isNew)),

    addToolToFavorites({ tool }: { tool: MaybeRef<Tool> }) {
      const toolPath = get(tool).path;
      if (toolPath) {
        favoriteToolsName.value.push(toolPath);
      }
    },

    removeToolFromFavorites({ tool }: { tool: MaybeRef<Tool> }) {
      favoriteToolsName.value = favoriteToolsName.value.filter(
        (name) => get(tool).name !== migratePath(name) && get(tool).path !== migratePath(name),
      );
    },

    isToolFavorite({ tool }: { tool: MaybeRef<Tool> }) {
      const saved = favoriteToolsName.value.map(migratePath);
      return saved.includes(get(tool).name) || saved.includes(get(tool).path);
    },

    updateFavoriteTools(newOrder: ToolWithCategory[]) {
      favoriteToolsName.value = newOrder.map((tool) => tool.path);
    },
  };
});
