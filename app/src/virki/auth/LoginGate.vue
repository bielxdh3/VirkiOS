<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { appBaseUrl } from '@/utils/base-url';
import { useVirkiSession } from './session';

// Wraps a tool that needs a Virki sign-in (`requiresLogin` in the registry). The tool itself is only rendered once the
// sign-in service says a session is live, so a locked tool makes no request of its own for an anonymous visitor.
const { t } = useI18n();
const route = useRoute();
const { state, refresh } = useVirkiSession();
const loginAction = `${appBaseUrl}auth/login`;
const returnTo = computed(() => `${appBaseUrl}${route.path.replace(/^\/+/, '')}`);
const refusal = computed(() => (route.query.login === 'denied' ? 'denied' : route.query.login === 'failed' ? 'failed' : null));

onMounted(refresh);
</script>

<template>
  <div class="vk-login-gate" data-test="login-gate">
    <slot v-if="state === 'signedIn'" />
    <section v-else class="lock" role="status" aria-live="polite" data-test="lock">
      <template v-if="state === 'checking'">
        <p data-test="checking">{{ t('virkiAuth.checking') }}</p>
      </template>
      <template v-else-if="state === 'unavailable'">
        <h2>{{ t('virkiAuth.unavailableTitle') }}</h2>
        <p data-test="unavailable">{{ t('virkiAuth.unavailable') }}</p>
        <button type="button" class="vk-lock-btn" data-test="retry" @click="refresh">{{ t('virkiAuth.retry') }}</button>
      </template>
      <template v-else>
        <h2>{{ t('virkiAuth.lockedTitle') }}</h2>
        <p>{{ t('virkiAuth.lockedBody') }}</p>
        <p v-if="refusal" class="refusal" data-test="refusal">{{ t(refusal === 'denied' ? 'virkiAuth.denied' : 'virkiAuth.failed') }}</p>
        <form method="post" :action="loginAction" data-test="login-form">
          <input type="hidden" name="return_to" :value="returnTo">
          <button type="submit" class="vk-lock-btn" data-test="sign-in">{{ t('virkiAuth.signIn') }}</button>
        </form>
      </template>
    </section>
  </div>
</template>

<style scoped>
.lock {
  max-width: 520px;
  margin: 24px auto;
  padding: 24px;
  text-align: center;
  background: var(--vk-sidebar);
  border: 1px solid var(--vk-border);
  border-radius: 12px;
}
.lock h2 { margin: 0 0 8px; font-size: 18px; }
.lock p { margin: 0 0 16px; color: var(--vk-text-2); line-height: 1.5; }
.refusal { color: var(--vk-text); }
.vk-lock-btn {
  min-height: 44px;
  padding: 0 20px;
  font: inherit;
  font-weight: 600;
  color: var(--vk-brand-on);
  background: var(--vk-brand);
  border: 0;
  border-radius: 10px;
  cursor: pointer;
}
.vk-lock-btn:focus-visible { outline: 2px solid var(--vk-text); outline-offset: 3px; }
</style>
