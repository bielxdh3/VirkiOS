<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { usePrefsStore } from '../../kit/prefs.store';
import { templateFor } from '../index';
import { galleryConfigs } from './configs';

const { t } = useI18n();
const prefs = usePrefsStore();
const current = ref(galleryConfigs[0].id);
// A new key remounts the demo, which plays its entrance again.
const run = ref(0);

const config = computed(() => galleryConfigs.find((c) => c.id === current.value) ?? galleryConfigs[0]);
const Template = computed(() => defineAsyncComponent(templateFor(config.value)));
const motions = ['completas', 'reduzidas', 'desligadas'] as const;
</script>

<template>
  <div class="vk-gallery">
    <header class="vk-gallery-head">
      <h1>{{ t('vkGallery.title') }}</h1>
      <p>{{ t('vkGallery.intro') }}</p>
      <nav class="vk-gallery-nav" :aria-label="t('vkGallery.nav')">
        <button
          v-for="c in galleryConfigs"
          :key="c.id"
          type="button"
          class="vk-gallery-tab"
          :class="{ 'vk-gallery-tab-on': c.id === current }"
          :aria-current="c.id === current ? 'page' : undefined"
          :data-template="c.template"
          @click="current = c.id; run++"
        >
          {{ t(`vkGallery.templates.${c.template}`) }}
        </button>
      </nav>
      <div class="vk-gallery-tools">
        <button type="button" class="vk-gallery-tab" data-test="replay" @click="run++">{{ t('vkGallery.replay') }}</button>
        <span class="vk-gallery-label">{{ t('prefs.motion.label') }}:</span>
        <button v-for="m in motions" :key="m" type="button" class="vk-gallery-tab" :class="{ 'vk-gallery-tab-on': prefs.motion === m }" :aria-pressed="prefs.motion === m" @click="prefs.motion = m; run++">{{ t(`prefs.motion.${m}`) }}</button>
      </div>
    </header>
    <component :is="Template" :key="`${current}-${run}`" :config="config" />
  </div>
</template>

<style scoped>
.vk-gallery {
  min-height: 100vh;
  padding-bottom: 80px;
  font-family: var(--vk-font);
  color: var(--vk-text);
}

.vk-gallery-head {
  max-width: 960px;
  padding: 24px 32px 0;
  margin: 0 auto;
}

.vk-gallery-head h1 {
  margin: 0 0 4px;
  font-size: 20px;
}

.vk-gallery-head p {
  margin: 0 0 16px;
  font-size: 13px;
  color: var(--vk-text-2);
}

.vk-gallery-nav,
.vk-gallery-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}

.vk-gallery-label {
  font-size: 12.5px;
  color: var(--vk-text-2);
}

.vk-gallery-tab {
  min-height: 36px;
  padding: 0 12px;
  font: inherit;
  font-size: 13px;
  color: var(--vk-text-2);
  cursor: pointer;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: 8px;
}

.vk-gallery-tab:hover {
  color: var(--vk-text);
}

.vk-gallery-tab-on {
  color: var(--vk-text);
  background: var(--vk-surface-active);
  border-color: var(--vk-brand);
}

.vk-gallery-tab:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 2px;
}

@media (max-width: 640px) {
  .vk-gallery-head {
    padding: 16px 16px 0;
  }

  .vk-gallery-tab {
    min-height: 44px;
  }
}
</style>
