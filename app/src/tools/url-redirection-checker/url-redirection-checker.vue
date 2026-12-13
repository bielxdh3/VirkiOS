<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { postServerApi, serverApiErrorMessage } from '../_server-api/server-api';

const { t } = useI18n();

export interface Hop {
  index: number;
  url: string;
  status_code: number;
  duration_ms: number;
  headers: Record<string, string>;
  is_redirect: boolean;
  location?: string | null;
  body_preview?: string | null;
  body_truncated: boolean;
}

export interface RedirectChain {
  input_url: string;
  final_url: string;
  hop_count: number;
  chain: Hop[];
  warnings: string[];
  https_fallback?: boolean;
}

const url = ref('');
const method = ref<'GET' | 'HEAD'>('GET');
const userAgent = ref('Mozilla/5.0 (Copilot Redirect Checker)');
const previewBytes = ref(512);
const includeBody = ref(false);
const maxHops = ref(10);
const includeBodyLabelId = useId();

const loading = ref(false);
const error = ref<string | null>(null);
const result = ref<RedirectChain | null>(null);
const announcement = ref('');

async function runRedirectChain() {
  error.value = null;
  announcement.value = '';
  result.value = null;
  loading.value = true;

  try {
    result.value = await postServerApi<RedirectChain>('redirects', {
      url: url.value,
      method: method.value,
      user_agent: userAgent.value,
      preview_bytes: previewBytes.value,
      include_body: includeBody.value,
      max_hops: maxHops.value,
    });
    announcement.value = t('tools.url-redirection-checker.texts.announcement-complete');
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
    <n-form label-placement="left" label-width="100px" mb-2>
      <n-form-item :label="t('tools.url-redirection-checker.texts.label-url')">
        <n-input
          v-model:value="url"
          :placeholder="t('tools.url-redirection-checker.texts.placeholder-https-example-com')"
        />
      </n-form-item>

      <n-form-item :label="t('tools.url-redirection-checker.texts.label-method')">
        <n-select
          v-model:value="method"
          :options="[
            { label: t('tools.url-redirection-checker.texts.label-get'), value: 'GET' },
            { label: t('tools.url-redirection-checker.texts.label-head'), value: 'HEAD' },
          ]"
        />
      </n-form-item>

      <n-form-item :label="t('tools.url-redirection-checker.texts.label-user-agent')">
        <n-input v-model:value="userAgent" />
      </n-form-item>

      <n-form-item :label="t('tools.url-redirection-checker.texts.label-max-hops')">
        <n-input-number v-model:value="maxHops" :min="1" :max="10" />
      </n-form-item>

      <div flex flex-wrap items-center justify-center gap-x-6 gap-y-2>
        <!-- Own row instead of an n-form-item label: the fixed label box let long (pt) text run under the switch. -->
        <div flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 mb-6>
          <span :id="includeBodyLabelId" min-w-0>{{ t('tools.url-redirection-checker.texts.label-include-body-preview') }}</span>
          <n-switch v-model:value="includeBody" :aria-labelledby="includeBodyLabelId" flex-shrink-0 />
        </div>

        <n-form-item v-if="includeBody" :label="t('tools.url-redirection-checker.texts.label-preview-bytes')">
          <n-input-number v-model:value="previewBytes" :min="0" :max="4096" />
        </n-form-item>
      </div>
    </n-form>

    <n-space justify="center" mb-2>
      <n-button :loading="loading" type="primary" :disabled="!url" @click="runRedirectChain">{{
        t('tools.url-redirection-checker.texts.tag-inspect-redirect-chain')
      }}</n-button>
    </n-space>

    <c-alert v-if="error" type="error" mb-2>
      {{ error }}
    </c-alert>

    <!-- Warnings -->
    <n-alert
      v-if="result?.https_fallback || result?.warnings?.length"
      type="warning"
      :title="t('tools.url-redirection-checker.texts.title-warnings')"
      mb-2
    >
      <ul>
        <li v-if="result?.https_fallback">{{ t('tools.url-redirection-checker.texts.warning-https-fallback') }}</li>
        <li v-for="w in result?.warnings ?? []" :key="w">{{ w }}</li>
      </ul>
    </n-alert>

    <c-card :title="t('tools.url-redirection-checker.texts.title-summary')" v-if="result" mb-2>
      <input-copyable
        mb-1
        :label="t('tools.url-redirection-checker.texts.label-input-url')"
        label-width="100px"
        label-position="left"
        :value="result.input_url"
      />
      <input-copyable
        mb-1
        :label="t('tools.url-redirection-checker.texts.label-final-url')"
        label-width="100px"
        label-position="left"
        :value="result.final_url"
      />
      <input-copyable
        :label="t('tools.url-redirection-checker.texts.label-hop-count')"
        label-width="100px"
        label-position="left"
        :value="result.hop_count.toString()"
      />
    </c-card>

    <c-card :title="t('tools.url-redirection-checker.texts.title-redirect-chain')" v-if="result" mb-2>
      <!-- Only the table scrolls sideways on narrow screens, not the whole tool. -->
      <div overflow-x-auto max-w-full>
        <n-table :bordered="true">
          <thead>
            <tr>
              <th>{{ t('tools.url-redirection-checker.texts.tag-hop-number') }}</th>
              <th>{{ t('tools.url-redirection-checker.texts.tag-url') }}</th>
              <th>{{ t('tools.url-redirection-checker.texts.tag-status') }}</th>
              <th>{{ t('tools.url-redirection-checker.texts.tag-duration') }}</th>
              <th>{{ t('tools.url-redirection-checker.texts.tag-redirect') }}</th>
              <th>{{ t('tools.url-redirection-checker.texts.tag-location') }}</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="hop in result.chain" :key="hop.index">
              <tr>
                <td>{{ hop.index }}</td>
                <td>{{ hop.url }}</td>
                <td>
                  <n-tag
                    :type="
                      hop.status_code >= 400
                        ? 'error'
                        : hop.status_code >= 300 && hop.status_code < 400
                          ? 'warning'
                          : 'success'
                    "
                  >
                    {{ hop.status_code }}
                  </n-tag>
                </td>
                <td>{{ hop.duration_ms }} ms</td>
                <td>{{ t(hop.is_redirect ? 'tools.url-redirection-checker.texts.label-yes' : 'tools.url-redirection-checker.texts.label-no') }}</td>
                <td>{{ hop.location || '-' }}</td>
              </tr>
              <tr>
                <td colspan="6">
                  <details>
                    <summary>{{ t('tools.url-redirection-checker.texts.tag-headers-body-preview') }}</summary>
                    <textarea-copyable
                      v-if="hop.headers"
                      word-wrap
                      :value="JSON.stringify(hop.headers, null, 2)"
                      language="json"
                      mb-1
                    />
                    <textarea-copyable v-if="hop.body_preview" word-wrap :value="hop.body_preview" mb-1 />
                    <span v-else>{{ t('tools.url-redirection-checker.texts.tag-') }}</span>
                    <n-space justify="center">
                      <n-tag v-if="hop.body_truncated" type="warning">{{
                        t('tools.url-redirection-checker.texts.tag-truncated')
                      }}</n-tag>
                    </n-space>
                  </details>
                </td>
              </tr>
            </template>
          </tbody>
        </n-table>
      </div>
    </c-card>
  </div>
</template>
