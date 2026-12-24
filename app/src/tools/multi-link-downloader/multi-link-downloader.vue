<script setup lang="ts">
/* NO EXTRACT SCRIPT */
import { downloadLinks } from './multi-link-downloader.service';
import { serverApiErrorMessage } from '../_server-api/server-api';

const { t } = useI18n();
const links = ref('');
const loading = ref(false);
const error = ref('');
const announcement = ref('');

async function downloadMultiLinks() {
  loading.value = true;
  error.value = '';
  announcement.value = '';
  try {
    await downloadLinks(links.value);
    announcement.value = t('tools.multi-link-downloader.texts.announcement-started');
  } catch (err) {
    error.value = serverApiErrorMessage(err, t);
  } finally {
    loading.value = false;
  }
}

function clearInput() {
  links.value = '';
  error.value = '';
  announcement.value = '';
}
</script>

<template>
  <c-card>
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</div>
    <div role="alert" aria-live="assertive" aria-atomic="true">
      <c-alert v-if="error" type="error" mb-2>{{ error }}</c-alert>
    </div>
    <div class="mb-4 flex flex-wrap justify-between">
      <n-button class="mr-2" :disabled="!links.trim() || loading" :loading="loading" @click="downloadMultiLinks">
        {{ t('tools.multi-link-downloader.texts.tag-start-download') }}
      </n-button>
      <n-button class="ml-2" :disabled="loading" @click="clearInput">
        {{ t('tools.multi-link-downloader.texts.tag-clear') }}
      </n-button>
    </div>

    <c-input-text
      v-model:value="links"
      :placeholder="t('tools.multi-link-downloader.texts.placeholder-add-links-separated-by-new-lines')"
      multiline
      :rows="20"
    />
  </c-card>
</template>
