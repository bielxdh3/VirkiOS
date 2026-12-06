<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import ShieldCheck from '~icons/tabler/shield-check';

const { t } = useI18n();
</script>

<template>
  <span class="vk-privacy"><ShieldCheck aria-hidden="true" />{{ t('vkParts.privacy') }}</span>
</template>

<style scoped>
.vk-privacy {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--vk-ok);
}
</style>
