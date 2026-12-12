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

async function checkPort() {
  loading.value = true;
  error.value = '';
  result.value = null;
  try {
    result.value = await postServerApi<PortCheckResult>('ports/check', {
      host: targetHost.value,
      port: Number(targetPort.value),
    });
  } catch (err) {
    error.value = serverApiErrorMessage(err, t);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div>
    <n-alert type="info" mb-2>{{ t('tools.tcp-udp-port-tester.texts.public-only') }}</n-alert>
    <n-form label-placement="left" label-width="auto" mb-2>
      <n-form-item :label="t('tools.tcp-udp-port-tester.texts.label-target')">
        <n-input
          v-model:value="targetHost"
          :placeholder="t('tools.tcp-udp-port-tester.texts.placeholder-target-ip')"
          autocomplete="url"
          mr-1
        />
        <n-input-number
          v-model:value="targetPort"
          :placeholder="t('tools.tcp-udp-port-tester.texts.placeholder-port')"
          :min="1"
          :max="65535"
          mr-1
        />
        <n-button type="primary" :loading="loading" :disabled="!targetHost" @click="checkPort">
          {{ t('tools.tcp-udp-port-tester.texts.tag-check-port') }}
        </n-button>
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
