import { appBaseUrl as base } from '@/utils/base-url';
import { isStandalone } from '@/virki/download/standalone';
import type { ToolsSettings } from '@/utils/tools-settings';

export { type ToolsSettings, getToolsSettingString } from '@/utils/tools-settings';

// Optional per-deployment settings. Lives in its own top-level-await module so the
// fetch runs concurrently with the config fetches in src/tools/index.ts (sibling async
// module subgraphs evaluate in parallel) instead of serially after them.
async function loadToolsSettings(): Promise<ToolsSettings> {
  if (isStandalone()) {
    return {};
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(`${base}tools-settings.json`, { signal: controller.signal });
    return response.ok ? ((await response.json()) as ToolsSettings) : {};
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}

export const toolsSettings: ToolsSettings = await loadToolsSettings();

/**
 * `"offline": true` in tools-settings.json marks a deployment without internet access (an air-gapped intranet).
 * Tools that only work with internet are hidden, and tools with a bundled or mirrored fallback switch to it.
 */
export const isOfflineMode = toolsSettings.offline === true;
