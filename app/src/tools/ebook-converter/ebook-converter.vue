<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<template>
  <c-card>
    <p data-test="coming-soon">{{ t('tools.ebook-converter.texts.coming-soon') }}</p>
  </c-card>
</template>
