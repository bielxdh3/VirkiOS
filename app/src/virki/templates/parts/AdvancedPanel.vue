<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { Component } from 'vue';
import Adjustments from '~icons/tabler/adjustments-horizontal';
import ChevronDown from '~icons/tabler/chevron-down';
import type { VkOption } from '../../kit/define-vk-tool';
import { usePrefsStore } from '../../kit/prefs.store';
import OptionField from './OptionField.vue';

const props = defineProps<{
  toolId: string;
  groups: { group: string; icon: Component; options: VkOption[] }[];
  modelValue: Record<string, unknown>;
}>();
const emit = defineEmits<{ (e: 'update:modelValue', value: Record<string, unknown>): void }>();

const { t } = useI18n();
const prefs = usePrefsStore();
const open = ref(false);
const root = ref<HTMLElement>();
const uid = useId();
const regionId = `vk-adv-${uid}`;
const count = computed(() => props.groups.reduce((n, g) => n + g.options.length, 0));

function scrollToPanel() {
  const el = root.value;
  if (!el) {
    return;
  }
  const top = el.getBoundingClientRect().top + window.scrollY - 76;
  window.scrollTo({ top: Math.max(0, top), behavior: prefs.motion === 'desligadas' ? 'auto' : 'smooth' });
}

// State flips at once; scrolling is an extra, delayed by one timer (never by transition events).
// The panel grows while it opens, so the target is measured when the timer fires.
let scrollTimer: ReturnType<typeof setTimeout> | undefined;
function toggle() {
  open.value = !open.value;
  clearTimeout(scrollTimer);
  if (open.value && prefs.advanced === 'rolar') {
    scrollTimer = setTimeout(scrollToPanel, 300);
  }
}
onUnmounted(() => clearTimeout(scrollTimer));
</script>

<template>
  <div ref="root" class="vk-adv" :class="{ 'vk-adv-open': open }">
    <button type="button" class="vk-adv-head" :aria-label="`${t('vkParts.advanced.title')}, ${t('vkParts.advanced.count', count)}`" :aria-expanded="open" :aria-controls="regionId" @click="toggle">
      <Adjustments aria-hidden="true" />
      {{ t('vkParts.advanced.title') }}
      <span class="vk-adv-count">{{ t('vkParts.advanced.count', count) }}</span>
      <ChevronDown class="vk-adv-chev" aria-hidden="true" />
    </button>
    <div :id="regionId" class="vk-adv-wrap" role="region" :aria-label="t('vkParts.advanced.region')" v-bind="open ? {} : { inert: true }">
      <div class="vk-adv-clip">
        <div class="vk-adv-body">
          <section v-for="g in groups" :key="g.group" class="vk-adv-group">
            <h4><component :is="g.icon" aria-hidden="true" />{{ t(`tools.${toolId}.advanced.${g.group}`) }}</h4>
            <OptionField
              v-for="option in g.options"
              :key="option.key"
              :tool-id="toolId"
              :option="option"
              :model-value="modelValue[option.key]"
              @update:model-value="emit('update:modelValue', { ...modelValue, [option.key]: $event })"
            />
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vk-adv {
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-adv-head {
  display: flex;
  gap: 10px;
  align-items: center;
  width: 100%;
  height: 50px;
  padding: 0 16px;
  font: inherit;
  font-weight: 500;
  color: var(--vk-text);
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: var(--vk-radius);
}

.vk-adv-head:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: -2px;
}

.vk-adv-count {
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 400;
  color: var(--vk-text-2);
  background: var(--vk-surface-active);
  border-radius: 20px;
}

.vk-adv-chev {
  margin-left: auto;
  color: var(--vk-text-2);
  transition: transform 0.3s var(--vk-ease);
}

.vk-adv-open .vk-adv-chev {
  transform: rotate(180deg);
}

.vk-adv-wrap {
  display: grid;
  grid-template-rows: 0fr;
  visibility: hidden;
  opacity: 0;
  transition: grid-template-rows 0.42s var(--vk-ease), opacity 0.3s ease, visibility 0s 0.42s;
}

.vk-adv-open .vk-adv-wrap {
  grid-template-rows: 1fr;
  visibility: visible;
  opacity: 1;
  transition-delay: 0s;
}

.vk-adv-clip {
  min-height: 0;
  overflow: hidden;
}

.vk-adv-body {
  display: grid;
  grid-auto-rows: 1fr;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
  padding: 16px;
  border-top: 1px solid var(--vk-border);
}

.vk-adv-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: var(--vk-sidebar);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}

.vk-adv-group h4 {
  display: flex;
  gap: 8px;
  align-items: center;
  height: 18px;
  margin: 0 0 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--vk-brand-text);
  text-transform: uppercase;
  letter-spacing: 0.07em;
}

@media (max-width: 640px) {
  .vk-adv-head {
    height: 56px;
  }
}
</style>
