<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { postServerApi, serverApiErrorMessage } from '../_server-api/server-api';

const { t } = useI18n();
const inputUrls = ref('');
const results = ref<{
  short: string;
  expanded: string | null;
  ok: boolean;
  status: string;
  https_fallback?: boolean;
}[]>([]);
const error = ref('');
const loading = ref(false);
const announcement = ref('');

async function expandUrls() {
  results.value = [];
  error.value = '';
  announcement.value = '';
  loading.value = true;
  const urls = inputUrls.value
    .split('\n')
    .map((url) => url.trim())
    .filter(Boolean);

  try {
    const response = await postServerApi<{
      results: {
        short: string;
        expanded: string | null;
        ok: boolean;
        status: string;
        https_fallback?: boolean;
      }[];
    }>('short-urls/expand', { urls });
    results.value = response.results.map((result) => ({
      ...result,
      status: t(`tools.short-urls-expander.texts.${result.https_fallback ? 'https-fallback' : result.status.replace('_', '-')}`),
    }));
    announcement.value = t('tools.short-urls-expander.texts.announcement-complete');
  } catch (err) {
    error.value = serverApiErrorMessage(err, t);
    announcement.value = error.value;
  } finally {
    loading.value = false;
  }
}

function downloadCsv() {
  if (!results.value.length) {
    return;
  }

  const header = [
    t('tools.short-urls-expander.texts.short-url'),
    t('tools.short-urls-expander.texts.expanded-url'),
    t('tools.short-urls-expander.texts.tag-status'),
  ];
  const rows = results.value.map((result) => [result.short, result.expanded ?? '', result.status]);
  const csvContent = [header, ...rows]
    .map((row) => row.map((field) => `"${String(field).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'expanded_urls.csv';
  link.click();
  URL.revokeObjectURL(objectUrl);
}
</script>

<template>
  <div>
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</div>
    <NSpace vertical>
      <c-input-text
        v-model:value="inputUrls"
        :label="t('tools.short-urls-expander.texts.label-short-urls-to-expand')"
        multiline
        rows="5"
        :placeholder="t('tools.short-urls-expander.texts.placeholder-enter-short-urls-one-per-line')"
        clearable
        mb-1
      />
      <n-space justify="center" mb-2>
        <NButton type="primary" :loading="loading" @click="expandUrls">
          {{ t('tools.short-urls-expander.texts.tag-expand-all') }}
        </NButton>
      </n-space>

      <c-card v-if="results.length" :title="t('tools.short-urls-expander.texts.title-result')">
        <n-space justify="center" mb-2>
          <NButton type="primary" @click="downloadCsv">
            {{ t('tools.short-urls-expander.texts.tag-download-resuls-as-csv') }}
          </NButton>
        </n-space>
        <!-- Only the table scrolls sideways on narrow screens, not the whole tool. -->
        <div overflow-x-auto max-w-full>
          <n-table>
            <thead>
              <tr>
                <th width="30%">{{ t('tools.short-urls-expander.texts.tag-short-url') }}</th>
                <th width="45%">{{ t('tools.short-urls-expander.texts.tag-expanded-url') }}</th>
                <th>{{ t('tools.short-urls-expander.texts.tag-link') }}</th>
                <th>{{ t('tools.short-urls-expander.texts.tag-status') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(url, index) of results" :key="index">
                <td>{{ url.short }}</td>
                <td><input-copyable :value="url.expanded ?? ''" /></td>
                <td>
                  <n-a v-if="url.expanded" :href="url.expanded" target="_blank" rel="noopener noreferrer">
                    {{ t('tools.short-urls-expander.texts.tag-open-url') }}
                  </n-a>
                </td>
                <td :style="{ color: url.ok ? 'green' : 'red' }">{{ url.status }}</td>
              </tr>
            </tbody>
          </n-table>
        </div>
      </c-card>

      <NAlert v-if="error" type="error">{{ error }}</NAlert>
    </NSpace>
  </div>
</template>
