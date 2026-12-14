import type { ToolsSettings } from '@/utils/tools-settings';
import type { Component } from 'vue';

export interface Tool {
  name: string;
  path: string;
  description: string;
  keywords: string[];
  component: () => Promise<Component>;
  icon: Component;
  redirectFrom?: string[];
  isNew: boolean;
  createdAt?: Date;
  npmPackages?: string[];
  externAccessDescription?: string;
  /**
   * Whether the tool needs internet access to be useful. When the deployment sets `"offline": true` in
   * tools-settings.json, tools for which this is (or returns) true are hidden. Use the function form for tools that
   * work offline once an intranet mirror is configured in tools-settings.json.
   */
  requiresInternet?: boolean | ((settings: ToolsSettings) => boolean);
  footer?: string;
  /**
   * The tool needs a Virki sign-in: the page renders it only for a signed-in visitor (virki/auth/LoginGate.vue) and its
   * server routes live under /api/v1/private/, which nginx only opens for a live session.
   */
  requiresLogin?: boolean;
  category: string;
  externalHTMLContent?: string;
  /** Tool served by another app on the same origin (a sub-app): opening it navigates away from the SPA. */
  externalUrl?: string;
  /** Directory name under src/tools/ (filled in by tools/index.ts; it can differ from the route path). */
  folder?: string;
  /** Where the code lives. `original: null` marks a tool created in Virki (no upstream code). Defaults to the route slug. */
  source?: { original?: string | null; virki?: string; license?: string };
  /** Set for tools made with defineVkTool (virki/kit/define-vk-tool.ts): which screen template renders it. */
  vk?: { template: string };
}

export interface ExternalTool {
  name: string;
  path: string;
  description?: string;
  keywords?: string[];
  icon?: Component;
  redirectFrom?: string[];
  isNew: boolean;
  createdAt?: Date;
  category: string;
  markdownContent?: string;
  href?: string;
}

export interface ToolCategory {
  name: string;
  components: Tool[];
}

export interface ToolsFilter {
  excludeCategoryFilterRegex?: string;
  includeCategoryFilterRegex?: string;
  excludeToolsFilterRegex?: string;
  includeToolsFilterRegex?: string;
}

export type ToolWithCategory = Tool & { category: string; rawCategory?: string };
