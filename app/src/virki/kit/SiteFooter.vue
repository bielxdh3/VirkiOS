<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

// Where the corresponding source of the whole portal lives, and the license/credits table.
const REPO = 'https://github.com/bielxdh3/VirkiOS';
const credits = [
  { name: 'it-tools (sharevb)', href: 'https://github.com/sharevb/it-tools', license: 'GPL-3.0' },
  { name: 'CyberChef', href: 'https://github.com/gchq/CyberChef', license: 'Apache-2.0' },
  { name: 'BentoPDF', href: 'https://github.com/alam00000/bentopdf', license: 'AGPL-3.0' },
  { name: 'OmniTools', href: 'https://github.com/iib0011/omni-tools', license: 'MIT' },
  { name: 'whisper.cpp', href: 'https://github.com/ggml-org/whisper.cpp', license: 'MIT' },
  { name: 'MyIP', href: 'https://github.com/jason5ng32/MyIP', license: 'AGPL-3.0' },
];
</script>

<template>
  <footer class="vk-site-footer" data-test="site-footer">
    <p class="notice" data-test="agpl-notice">
      {{ t('siteFooter.notice') }}
      <a data-test="source-link" :href="REPO" target="_blank" rel="noopener noreferrer">{{ t('siteFooter.source') }}</a>
      ·
      <a data-test="licenses-link" :href="`${REPO}/blob/main/docs/licencas-terceiros.md`" target="_blank" rel="noopener noreferrer">{{ t('siteFooter.licenses') }}</a>
    </p>
    <p class="credits" data-test="credits">
      <span>{{ t('siteFooter.credits') }}</span>
      <template v-for="credit in credits" :key="credit.name">
        <a :href="credit.href" target="_blank" rel="noopener noreferrer">{{ credit.name }}</a><span class="lic"> {{ credit.license }}</span>
      </template>
    </p>
  </footer>
</template>

<style scoped>
.vk-site-footer {
  padding: 8px 24px 24px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--vk-text-2);
  text-align: right;
}
.vk-site-footer p { margin: 0 0 4px; }
.credits { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px 10px; align-items: baseline; }
.lic { opacity: 0.8; margin-left: -6px; }
a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
a:hover { color: var(--vk-text); }
a:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: 2px; border-radius: 4px; }
@media (max-width: 640px) {
  .vk-site-footer { padding: 8px 16px 20px; text-align: left; }
  .credits { justify-content: flex-start; }
  a { display: inline-block; padding: 10px 2px; }
}
</style>
