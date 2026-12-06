<script setup lang="ts">
import BrandGithub from '~icons/tabler/brand-github';
import Code from '~icons/tabler/code';
import { useI18n } from 'vue-i18n';
import { sourceLinks } from './source-links';
import type { Tool } from '@/tools/tools.types';

const props = defineProps<{ tool: Pick<Tool, 'path' | 'source'> }>();
const { t } = useI18n();
const links = computed(() => sourceLinks(props.tool));
</script>

<template>
  <div class="vk-code-links">
    <a v-if="links.original" class="cb" data-test="code-original" :href="links.original" target="_blank" rel="noopener noreferrer">
      <BrandGithub /> {{ t('toolPage.codeOriginal') }}
    </a>
    <a class="cb" data-test="code-virki" :href="links.virki" target="_blank" rel="noopener noreferrer">
      <Code /> {{ t('toolPage.codeVirki') }}
    </a>
  </div>
</template>

<style scoped>
.vk-code-links {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: auto;
  padding: 24px 24px 20px;
}
.cb {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  font-size: 12.5px;
  color: var(--vk-text-2);
  background: var(--vk-sidebar);
  border: 1px solid var(--vk-border);
  border-radius: 8px;
  text-decoration: none;
}
.cb:hover { color: var(--vk-text); border-color: var(--vk-surface-2); }
.cb:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: 2px; }
@media (max-width: 640px) {
  .vk-code-links { padding: 24px 16px 20px; }
  .cb { height: 44px; padding: 0 16px; }
}
</style>
