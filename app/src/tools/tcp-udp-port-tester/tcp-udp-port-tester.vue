<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useQueryParamOrStorage } from '@/composable/queryParams';
import { postServerApi, serverApiErrorMessage } from '../_server-api/server-api';

const { t } = useI18n();

interface PortCheckResult {
  host: string;
  port: number;
  open: boolean;
  status: 'open' | 'closed' | 'timeout';
}

const targetHost = useQueryParamOrStorage({
  name: 'target',
  storageName: 'tcp-port-tester:target',
  defaultValue: 'example.com',
});
const targetPort = useQueryParamOrStorage({ name: 'port', storageName: 'tcp-port-tester:port', defaultValue: 443 });
const loading = ref(false);
const error = ref('');
const result = ref<PortCheckResult | null>(null);
const announcement = ref('');

// Keep in step with the ports the server accepts (listed in the public-only text).
const ALLOWED_PORTS = [21, 22, 25, 53, 80, 110, 143, 443, 465, 587, 993, 995, 8080, 8443];

async function checkPort() {
  error.value = '';
  announcement.value = '';
  result.value = null;
  if (!ALLOWED_PORTS.includes(Number(targetPort.value))) {
    error.value = t('tools.tcp-udp-port-tester.texts.port-not-allowed');
    announcement.value = error.value;
    return;
  }
  loading.value = true;
  try {
    result.value = await postServerApi<PortCheckResult>('ports/check', {
      host: targetHost.value,
      port: Number(targetPort.value),
    });
    announcement.value = `${result.value.host}:${result.value.port}: ${t(`tools.tcp-udp-port-tester.texts.status-${result.value.status}`)}`;
  } catch (err) {
    error.value = serverApiErrorMessage(err, t);
    announcement.value = error.value;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div>
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</div>
    <n-alert type="info" mb-2>{{ t('tools.tcp-udp-port-tester.texts.public-only') }}</n-alert>
    <n-form label-placement="left" label-width="auto" mb-2>
      <n-form-item :label="t('tools.tcp-udp-port-tester.texts.label-target')">
        <div class="flex flex-wrap items-center gap-2 w-full" data-test-id="target-row">
          <n-input
            v-model:value="targetHost"
            class="min-w-48 flex-1"
            :placeholder="t('tools.tcp-udp-port-tester.texts.placeholder-target-ip')"
            autocomplete="url"
          />
          <n-input-number
            v-model:value="targetPort"
            class="min-w-24 w-32"
            :placeholder="t('tools.tcp-udp-port-tester.texts.placeholder-port')"
            :min="1"
            :max="65535"
          />
          <n-button type="primary" :loading="loading" :disabled="!targetHost" @click="checkPort">
            {{ t('tools.tcp-udp-port-tester.texts.tag-check-port') }}
          </n-button>
        </div>
      </n-form-item>
    </n-form>

    <n-alert v-if="error" type="error" mb-2>{{ error }}</n-alert>

    <n-card v-if="result" :title="t('tools.tcp-udp-port-tester.texts.title-result')">
      <n-space justify="center" mb-2>
        <n-tag :type="result.open ? 'success' : result.status === 'timeout' ? 'warning' : 'error'">
          {{ t(`tools.tcp-udp-port-tester.texts.status-${result.status}`) }}
        </n-tag>
      </n-space>
      <input-copyable :label="t('tools.tcp-udp-port-tester.texts.label-target')" :value="`${result.host}:${result.port}`" />
    </n-card>
  </div>
</template>
