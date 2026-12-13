<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
import { postServerApi, serverApiErrorMessage } from '../_server-api/server-api';

const loading = ref(false);
const error = ref<string | null>(null);
const announcement = ref('');

async function api<T>(route: string, body: unknown): Promise<T | undefined> {
  error.value = null;
  announcement.value = '';
  loading.value = true;

  try {
    return await postServerApi<T>(route, body);
  } catch (err) {
    error.value = serverApiErrorMessage(err, t);
    announcement.value = error.value;
  } finally {
    loading.value = false;
  }
}

type AnyDict = Record<string, any>;

interface CertificateCheckResult {
  ok: boolean;
  hostname: string;
  port: number;
  not_before?: string | null;
  not_after?: string | null;
  days_until_expiry?: number | null;
  subject?: AnyDict | null;
  issuer?: AnyDict | null;
  san?: any[] | null;
  error?: string | null;
}

interface HSTSCheckResult {
  ok: boolean;
  url: string;
  hsts_present: boolean;
  hsts_active: boolean;
  max_age?: number | null;
  include_subdomains: boolean;
  preload: boolean;
  raw_header?: string | null;
  error?: string | null;
}

interface RedirectCheckResult {
  ok: boolean;
  http_url: string;
  redirected: boolean;
  https_fallback?: boolean;
  final_url?: string | null;
  status_code?: number | null;
  redirect_chain?: { status_code: number; url: string; headers: Record<string, string> }[] | null;
  error?: string | null;
}

function prettyJSON(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function formatDate(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

function statusText(ok: boolean): string {
  return t(ok ? 'tools.https-tester.texts.label-status-ok' : 'tools.https-tester.texts.label-status-failed');
}

function hstsStatusText(result: HSTSCheckResult): string {
  if (result.hsts_active) {
    return t('tools.https-tester.texts.label-hsts-active');
  }
  if (result.hsts_present && result.max_age === 0) {
    return t('tools.https-tester.texts.label-hsts-revoked');
  }
  return t('tools.https-tester.texts.label-hsts-absent');
}

// Which pane is open, so the tab buttons can say so (aria-pressed).
const activeTab = ref('cert');

const certHost = ref('');
const certPort = ref('443');
const certResult = ref<CertificateCheckResult | null>(null);

const hstsUrl = ref('');
const hstsResult = ref<HSTSCheckResult | null>(null);

const redirectDomain = ref('');
const redirectResult = ref<RedirectCheckResult | null>(null);

// -------------------- Actions --------------------
async function runCertificate() {
  const result = await api<CertificateCheckResult>('https/certificate', {
    host: certHost.value,
    port: certPort.value,
  });
  certResult.value = result ?? null;
  if (result) {
    announcement.value = result.error ?? t(
      result.ok
        ? 'tools.https-tester.texts.announcement-certificate-ok'
        : 'tools.https-tester.texts.announcement-certificate-failed',
    );
  }
}

async function runHsts() {
  const result = await api<HSTSCheckResult>('https/hsts', { url: hstsUrl.value });
  hstsResult.value = result ?? null;
  if (result) {
    announcement.value = result.error ?? hstsStatusText(result);
  }
}

async function runRedirect() {
  const result = await api<RedirectCheckResult>('https/redirect', { domain: redirectDomain.value });
  redirectResult.value = result ?? null;
  if (result) {
    announcement.value = result.error ?? (result.https_fallback
      ? t('tools.https-tester.texts.warning-https-fallback')
      : t(result.redirected
        ? 'tools.https-tester.texts.announcement-redirect-detected'
        : 'tools.https-tester.texts.announcement-no-redirect'));
  }
}

const labelProps = {
  'label-position': 'left',
  'label-width': '120px',
};
</script>

<template>
  <div>
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</div>
    <n-tabs v-model:value="activeTab" type="line" animated>
      <n-tab-pane name="cert">
        <template #tab>
          <button type="button" class="tab-trigger" :aria-pressed="activeTab === 'cert'"><span class="tab-long">{{ t('tools.https-tester.texts.tab-certificate') }}</span></button>
        </template>
        <c-input-text
          v-model:value="certHost"
          :label="t('tools.https-tester.texts.label-host')"
          v-bind="labelProps"
          :placeholder="t('tools.https-tester.texts.placeholder-example-com')"
          mb-1
        />
        <c-input-text
          v-model:value="certPort"
          :label="t('tools.https-tester.texts.label-port')"
          v-bind="labelProps"
          :placeholder="t('tools.https-tester.texts.placeholder-443')"
          mb-1
        />
        <div class="mt-2" mb-2 flex justify-center>
          <n-button type="primary" :loading="loading" @click="runCertificate">{{
            t('tools.https-tester.texts.tag-check-certificate')
          }}</n-button>
        </div>

        <n-card v-if="certResult" :title="t('tools.https-tester.texts.title-result')">
          <n-space justify="center" mb-1>
            <n-tag :type="certResult.ok ? 'success' : 'error'" size="small">
              {{ statusText(certResult.ok) }}
            </n-tag>
          </n-space>

          <input-copyable
            :label="t('tools.https-tester.texts.label-hostname')"
            v-bind="labelProps"
            :value="certResult.hostname"
            mb-1
          />
          <input-copyable
            :label="t('tools.https-tester.texts.label-port')"
            v-bind="labelProps"
            :value="certResult.port"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-not-before')"
            v-bind="labelProps"
            :value="formatDate(certResult.not_before)"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-not-after')"
            v-bind="labelProps"
            :value="formatDate(certResult.not_after)"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-days-until-expiry')"
            v-bind="labelProps"
            :value="String(certResult.days_until_expiry)"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-subject')"
            v-bind="labelProps"
            :value="prettyJSON(certResult.subject)"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-issuer')"
            v-bind="labelProps"
            :value="prettyJSON(certResult.issuer)"
            mb-1
          />

          <input-copyable
            v-for="(san, index) in certResult.san"
            :key="index"
            :label="t('tools.https-tester.texts.label-sub-alt-name')"
            v-bind="labelProps"
            :value="prettyJSON(san)"
            mb-1
          />

          <n-alert v-if="certResult.error" type="error" :bordered="false" show-icon>
            {{ certResult.error }}
          </n-alert>
        </n-card>

        <c-alert v-if="error">
          {{ error }}
        </c-alert>
      </n-tab-pane>

      <!-- HSTS -->
      <n-tab-pane name="hsts">
        <template #tab>
          <button type="button" class="tab-trigger" :aria-pressed="activeTab === 'hsts'"><span class="tab-long">{{ t('tools.https-tester.texts.tab-hsts') }}</span></button>
        </template>
        <c-input-text
          v-model:value="hstsUrl"
          :label="t('tools.https-tester.texts.label-url')"
          v-bind="labelProps"
          :placeholder="t('tools.https-tester.texts.placeholder-https-example-com')"
          mb-1
        />
        <div class="mt-2" mb-2 flex justify-center>
          <n-button type="primary" :loading="loading" @click="runHsts">{{
            t('tools.https-tester.texts.tag-check-hsts')
          }}</n-button>
        </div>

        <n-card v-if="hstsResult" :title="t('tools.https-tester.texts.title-result')">
          <n-space justify="center" mb-1>
            <n-tag :type="hstsResult.ok ? 'success' : 'error'" size="small" mb-1>
              {{ statusText(hstsResult.ok) }}
            </n-tag>
          </n-space>

          <input-copyable
            :label="t('tools.https-tester.texts.label-url')"
            v-bind="labelProps"
            :value="hstsResult.url"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-hsts-present')"
            v-bind="labelProps"
            :value="hstsStatusText(hstsResult)"
            mb-1
          />

          <input-copyable
            v-if="hstsResult.max_age"
            :label="t('tools.https-tester.texts.label-max-age')"
            v-bind="labelProps"
            :value="String(hstsResult.max_age)"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-inc-subdomains')"
            v-bind="labelProps"
            :value="hstsResult.include_subdomains ? t('tools.https-tester.texts.label-yes') : t('tools.https-tester.texts.label-no')"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-preload')"
            v-bind="labelProps"
            :value="hstsResult.preload ? t('tools.https-tester.texts.label-yes') : t('tools.https-tester.texts.label-no')"
            mb-1
          />

          <input-copyable
            v-if="hstsResult.raw_header"
            :label="t('tools.https-tester.texts.label-raw-header')"
            v-bind="labelProps"
            :value="hstsResult.raw_header"
            mb-1
          />

          <n-alert v-if="hstsResult.error" type="error" :bordered="false" show-icon>
            {{ hstsResult.error }}
          </n-alert>
        </n-card>

        <c-alert v-if="error">
          {{ error }}
        </c-alert>
      </n-tab-pane>

      <!-- REDIRECT -->
      <n-tab-pane name="redirect">
        <template #tab>
          <button type="button" class="tab-trigger" :aria-pressed="activeTab === 'redirect'">
            <span class="tab-long tab-long--has-short">{{ t('tools.https-tester.texts.tab-http-https-redirect') }}</span>
            <span class="tab-short">{{ t('tools.https-tester.texts.tab-http-https-redirect-short') }}</span>
          </button>
        </template>
        <n-form>
          <c-input-text
            v-model:value="redirectDomain"
            :label="t('tools.https-tester.texts.label-domain')"
            v-bind="labelProps"
            :placeholder="t('tools.https-tester.texts.placeholder-example-com')"
            mb-1
          />
          <div class="mt-2" mb-2 flex justify-center>
            <n-button type="primary" :loading="loading" @click="runRedirect">{{
              t('tools.https-tester.texts.tag-check-redirect')
            }}</n-button>
          </div>
        </n-form>

        <n-card v-if="redirectResult" :title="t('tools.https-tester.texts.title-result')">
          <n-space justify="center" mb-1>
            <n-tag :type="redirectResult.ok ? 'success' : 'error'" size="small" mb-1>
              {{ statusText(redirectResult.ok) }}
            </n-tag>
          </n-space>

          <input-copyable
            :label="t('tools.https-tester.texts.label-http-url')"
            v-bind="labelProps"
            :value="redirectResult.http_url"
            mb-1
          />

          <n-alert v-if="redirectResult.https_fallback" type="warning" :bordered="false" show-icon mb-1>
            {{ t('tools.https-tester.texts.warning-https-fallback') }}
          </n-alert>

          <input-copyable
            :label="t('tools.https-tester.texts.label-redirected')"
            v-bind="labelProps"
            :value="redirectResult.redirected ? t('tools.https-tester.texts.label-yes') : t('tools.https-tester.texts.label-no')"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-final-url')"
            v-bind="labelProps"
            :value="redirectResult.final_url"
            mb-1
          />

          <input-copyable
            :label="t('tools.https-tester.texts.label-status-code')"
            v-bind="labelProps"
            :value="String(redirectResult.status_code)"
            mb-1
          />

          <input-copyable
            v-if="redirectResult.redirect_chain"
            :label="t('tools.https-tester.texts.label-redirect-chain')"
            v-bind="labelProps"
            :value="redirectResult.redirect_chain.map((r) => r.url).join(' → ')"
            mb-1
          />

          <n-card :title="t('tools.https-tester.texts.title-redirect-chain-details')">
            <textarea-copyable
              v-if="redirectResult.redirect_chain"
              :label="t('tools.https-tester.texts.label-redirect-chain')"
              :value="prettyJSON(redirectResult.redirect_chain)"
              mb-1
            />
          </n-card>

          <n-alert v-if="redirectResult.error" type="error" :bordered="false" show-icon>
            {{ redirectResult.error }}
          </n-alert>
        </n-card>

        <c-alert v-if="error">
          {{ error }}
        </c-alert>
      </n-tab-pane>
    </n-tabs>
  </div>
</template>

<style scoped>
.tab-trigger {
  background: none;
  border: 0;
  padding: 0;
  margin: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
  border-radius: 4px;
}

.tab-short {
  display: none;
}

/* On a phone the long redirect label does not fit next to the other two tabs. */
@media (max-width: 480px) {
  .tab-long--has-short {
    display: none;
  }

  .tab-short {
    display: inline;
  }
}

.tab-trigger:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 4px;
}
</style>
