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
      <a class="notice-link" data-test="source-link" :href="REPO" target="_blank" rel="noopener noreferrer">{{ t('siteFooter.source') }}</a>
      ·
      <a class="notice-link" data-test="licenses-link" :href="`${REPO}/blob/main/docs/licencas-terceiros.md`" target="_blank" rel="noopener noreferrer">{{ t('siteFooter.licenses') }}</a>
    </p>
    <p class="credits" data-test="credits">
      <span class="credit-intro">{{ t('siteFooter.credits') }}</span>
      <template v-for="credit in credits" :key="credit.name">
        <span class="credit-item" data-test="credit-item">
          <a class="credit-link" :href="credit.href" target="_blank" rel="noopener noreferrer">{{ credit.name }}</a>
          <span class="lic">{{ credit.license }}</span>
        </span>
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
  text-align: left;
}
.vk-site-footer p { margin: 0 0 4px; }
.credits { display: flex; flex-wrap: wrap; justify-content: flex-start; gap: 8px 12px; align-items: baseline; }
.credit-item { display: inline-flex; align-items: baseline; gap: 4px; white-space: nowrap; }
.lic { opacity: 0.8; }
a { color: inherit; text-decoration: underline; text-underline-offset: 2px; white-space: nowrap; }
a:hover { color: var(--vk-text); }
a:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: 2px; border-radius: 4px; }
@media (max-width: 640px) {
  .vk-site-footer { padding: 8px 16px 20px; text-align: left; }
  .credits { justify-content: flex-start; align-items: flex-start; gap: 4px 12px; }
  .credit-intro { display: inline-flex; align-items: center; min-height: 44px; }
  .credit-item { min-height: 44px; align-items: center; }
  .credit-link, .notice-link { display: inline-flex; align-items: center; min-height: 44px; padding: 0 2px; }
}
</style>
