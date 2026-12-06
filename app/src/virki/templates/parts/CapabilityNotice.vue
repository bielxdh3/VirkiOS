<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import WhyBox from './WhyBox.vue';

defineProps<{ missing: string[] }>();
const { t } = useI18n();
</script>

<template>
  <WhyBox v-if="missing.length" :what="t('vkParts.capability.what', { list: missing.join(', ') })" :todo="t('vkParts.capability.todo')" role="alert" tone="warn" />
</template>
