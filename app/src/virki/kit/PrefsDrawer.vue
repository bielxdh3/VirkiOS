<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import X from '~icons/tabler/x';
import ChevronDown from '~icons/tabler/chevron-down';
import { FONTS, loadFont } from './fonts';
import { usePrefsStore } from './prefs.store';
import type { AdvancedBehavior, Motion, TextSize } from './prefs.store';

const props = defineProps<{ show: boolean }>();
const emit = defineEmits<{ (e: 'update:show', value: boolean): void }>();

const { t } = useI18n();
const prefs = usePrefsStore();
const listRef = ref<HTMLElement>();
const listOpen = ref(false);
const toggleRef = ref<HTMLElement>();
const currentFont = computed(() => FONTS.find((f) => f.id === prefs.font) ?? FONTS[0]);
const fontLabel = (font: { id: string; label: string }) => (font.id === 'sistema' ? t('prefs.fontSystem') : font.label);

const textSizes: TextSize[] = ['pequeno', 'normal', 'grande'];
const motions: Motion[] = ['completas', 'reduzidas', 'desligadas'];
const advancedOptions: AdvancedBehavior[] = ['rolar', 'ficar'];

let opener: HTMLElement | null = null;

watch(
  () => props.show,
  async (open) => {
    if (open) {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    else {
      listOpen.value = false;
      await nextTick();
      opener?.focus();
      opener = null;
    }
  },
  { immediate: true },
);

// Every option is written in its own typeface, so the previews (regular weight only) are fetched
// when the list is opened, not when the panel is.
watch(listOpen, (open) => {
  if (open) {
    FONTS.forEach((font) => loadFont(font.id, { preview: true }).catch(() => {}));
  }
});

// Esc closes the font list first; only a second Esc closes the drawer. Listening on the document (capture)
// covers focus that is outside the drawer too.
function onEsc(event: KeyboardEvent) {
  if (event.key === 'Escape' && listOpen.value) {
    event.stopImmediatePropagation();
    listOpen.value = false;
    nextTick(() => toggleRef.value?.focus());
  }
}
onMounted(() => document.addEventListener('keydown', onEsc, true));
onUnmounted(() => document.removeEventListener('keydown', onEsc, true));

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
  <n-drawer :show="show" :width="380" placement="right" :close-on-esc="!listOpen" @update:show="(v: boolean) => emit('update:show', v)">
    <n-drawer-content :native-scrollbar="false">
      <template #header>
        <div class="vk-pref-head">
          <span>{{ t('prefs.title') }}</span>
          <button type="button" class="vk-pref-close" :aria-label="t('prefs.close')" @click="emit('update:show', false)"><X /></button>
        </div>
      </template>
      <section class="vk-pref">
        <h3 id="vk-pref-font">{{ t('prefs.font') }}</h3>
        <p class="vk-pref-hint">{{ t('prefs.fontHint') }}</p>
        <button type="button" ref="toggleRef" class="vk-font-toggle" aria-controls="vk-font-list" :aria-expanded="listOpen" :aria-labelledby="'vk-pref-font vk-font-current'" :style="{ fontFamily: currentFont.family }" @click="listOpen = !listOpen">
          <span id="vk-font-current">{{ fontLabel(currentFont) }}</span>
          <ChevronDown class="vk-chev" :class="{ open: listOpen }" aria-hidden="true" />
        </button>
        <ul v-if="listOpen" id="vk-font-list" ref="listRef" role="listbox" aria-labelledby="vk-pref-font" class="vk-fonts">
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
            <span>{{ fontLabel(font) }}</span>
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
.vk-pref-head { display: flex; justify-content: space-between; align-items: center; width: 100%; }
.vk-pref-close { background: none; border: 0; color: var(--vk-text-2); cursor: pointer; padding: 4px; border-radius: 6px; display: inline-flex; font-size: 18px; }
.vk-pref-close:hover { color: var(--vk-text); background: var(--vk-surface-active); }
.vk-font-toggle { display: flex; justify-content: space-between; align-items: center; width: 100%; margin-top: 8px; padding: 9px 12px; font-size: 15px; color: var(--vk-text); background: var(--vk-surface); border: 1px solid var(--vk-border); border-radius: var(--vk-radius); cursor: pointer; }
.vk-font-toggle:focus-visible, .vk-pref-close:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: 2px; }
.vk-chev { transition: transform 0.2s var(--vk-ease); }
.vk-chev.open { transform: rotate(180deg); }
.vk-pref-hint { margin: 6px 0 0; font-size: 12px; color: var(--vk-text-2); }
.vk-fonts { list-style: none; margin: 6px 0 0; padding: 0; max-height: 280px; overflow: auto; border: 1px solid var(--vk-border); border-radius: var(--vk-radius); }
.vk-fonts li { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; cursor: pointer; font-size: 15px; }
.vk-fonts li small { font-family: var(--vk-font); font-size: 11px; color: var(--vk-text-2); }
.vk-fonts li:hover { background: var(--vk-surface-active); }
.vk-fonts li.is-selected { background: var(--vk-surface-active); box-shadow: inset 3px 0 0 var(--vk-brand); }
.vk-fonts li:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: -2px; }
@media (max-width: 640px) {
  .vk-pref-close { min-width: 44px; min-height: 44px; align-items: center; justify-content: center; }
  .vk-font-toggle { min-height: 44px; }
  .vk-fonts li { min-height: 44px; }
}
</style>
