<script setup lang="ts">
import { inject } from 'vue';
import { routeLocationKey } from 'vue-router';
import { useI18n } from 'vue-i18n';
import ShieldCheck from '~icons/tabler/shield-check';
import World from '~icons/tabler/world';

const { t } = useI18n();
// A tool that calls a third-party site sets `externAccessDescription` (route meta): then the visitor's IP reaches that site.
const route = inject(routeLocationKey, null);
const external = computed(() => Boolean(route?.meta?.externAccessDescription));
</script>

<template>
  <span v-if="external" class="vk-privacy vk-privacy-third" data-test="third-party"><World aria-hidden="true" />{{ t('vkParts.privacyThirdParty') }}</span>
  <span v-else class="vk-privacy"><ShieldCheck aria-hidden="true" />{{ t('vkParts.privacy') }}</span>
</template>

<style scoped>
.vk-privacy {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--vk-ok);
}

.vk-privacy-third {
  color: var(--vk-warn);
}
</style>
