<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { FONTS, loadFont } from './fonts';
import { usePrefsStore } from './prefs.store';
import type { AdvancedBehavior, Motion, TextSize } from './prefs.store';

const props = defineProps<{ show: boolean }>();
const emit = defineEmits<{ (e: 'update:show', value: boolean): void }>();

const { t } = useI18n();
const prefs = usePrefsStore();
const listRef = ref<HTMLElement>();

const textSizes: TextSize[] = ['pequeno', 'normal', 'grande'];
const motions: Motion[] = ['completas', 'reduzidas', 'desligadas'];
const advancedOptions: AdvancedBehavior[] = ['rolar', 'ficar'];

let opener: HTMLElement | null = null;

watch(
  () => props.show,
  async (open) => {
    if (open) {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // Every option is written in its own typeface, so the whole list is fetched once the panel opens.
      await Promise.all(FONTS.map((font) => loadFont(font.id).catch(() => {})));
    }
    else {
      await nextTick();
      opener?.focus();
      opener = null;
    }
  },
  { immediate: true },
);

function onFontKey(event: KeyboardEvent, index: number) {
  const last = FONTS.length - 1;
  const target = { ArrowDown: Math.min(index + 1, last), ArrowUp: Math.max(index - 1, 0), Home: 0, End: last }[event.key];
  if (target === undefined) {
    return;
  }
  event.preventDefault();
  prefs.font = FONTS[target].id;
  nextTick(() => listRef.value?.querySelectorAll<HTMLElement>('[role="option"]')[target]?.focus());
}
</script>

<template>
  <n-drawer :show="show" :width="380" placement="right" close-on-esc @update:show="(v: boolean) => emit('update:show', v)">
    <n-drawer-content :title="t('prefs.title')" closable :native-scrollbar="false">
      <section class="vk-pref">
        <h3 id="vk-pref-font">{{ t('prefs.font') }}</h3>
        <p class="vk-pref-hint">{{ t('prefs.fontHint') }}</p>
        <ul ref="listRef" role="listbox" aria-labelledby="vk-pref-font" class="vk-fonts">
          <li
            v-for="(font, index) in FONTS"
            :key="font.id"
            role="option"
            :aria-selected="prefs.font === font.id"
            :tabindex="prefs.font === font.id ? 0 : -1"
            :class="{ 'is-selected': prefs.font === font.id }"
            :style="{ fontFamily: font.family }"
            @click="prefs.font = font.id"
            @keydown.enter.prevent="prefs.font = font.id"
            @keydown.space.prevent="prefs.font = font.id"
            @keydown="onFontKey($event, index)"
          >
            <span>{{ font.label }}</span>
            <small v-if="font.note">{{ t(`prefs.fontNotes.${font.note}`) }}</small>
          </li>
        </ul>
      </section>

      <section class="vk-pref">
        <h3>{{ t('prefs.textSize.label') }}</h3>
        <n-radio-group v-model:value="prefs.textSize" :name="'vk-text-size'" :aria-label="t('prefs.textSize.label')">
          <n-radio-button v-for="size in textSizes" :key="size" :value="size" :label="t(`prefs.textSize.${size}`)" />
        </n-radio-group>
      </section>

      <section class="vk-pref">
        <h3>{{ t('prefs.motion.label') }}</h3>
        <n-radio-group v-model:value="prefs.motion" :name="'vk-motion'" :aria-label="t('prefs.motion.label')">
          <n-radio-button v-for="m in motions" :key="m" :value="m" :label="t(`prefs.motion.${m}`)" />
        </n-radio-group>
        <p class="vk-pref-hint">{{ t('prefs.motion.hint') }}</p>
      </section>

      <section class="vk-pref">
        <h3>{{ t('prefs.advanced.label') }}</h3>
        <n-radio-group v-model:value="prefs.advanced" :name="'vk-advanced'" :aria-label="t('prefs.advanced.label')">
          <n-radio-button v-for="a in advancedOptions" :key="a" :value="a" :label="t(`prefs.advanced.${a}`)" />
        </n-radio-group>
      </section>

      <template #footer>
        <n-button @click="prefs.reset()">{{ t('prefs.reset') }}</n-button>
      </template>
    </n-drawer-content>
  </n-drawer>
</template>

<style scoped>
.vk-pref { margin-bottom: 20px; }
.vk-pref h3 { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--vk-text-2); }
.vk-pref-hint { margin: 6px 0 0; font-size: 12px; color: var(--vk-text-2); }
.vk-fonts { list-style: none; margin: 8px 0 0; padding: 0; max-height: 280px; overflow: auto; border: 1px solid var(--vk-border); border-radius: var(--vk-radius); }
.vk-fonts li { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; cursor: pointer; font-size: 15px; }
.vk-fonts li small { font-family: var(--vk-font); font-size: 11px; color: var(--vk-text-2); }
.vk-fonts li:hover { background: var(--vk-surface-active); }
.vk-fonts li.is-selected { background: var(--vk-surface-active); box-shadow: inset 3px 0 0 var(--vk-brand); }
.vk-fonts li:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: -2px; }
</style>
