<script setup lang="ts">
const props = defineProps<{ modelValue: string; options: { value: string; label: string }[]; label?: string }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();

const root = ref<HTMLElement>();
const pill = ref({ left: 0, width: 0, ready: false });

const selectedIndex = computed(() => Math.max(0, props.options.findIndex((o) => o.value === props.modelValue)));

function measure() {
  const el = root.value?.querySelectorAll<HTMLElement>('[role="radio"]')[selectedIndex.value];
  if (el) {
    pill.value = { left: el.offsetLeft, width: el.offsetWidth, ready: true };
  }
}

function select(value: string) {
  emit('update:modelValue', value);
}

function onKey(event: KeyboardEvent, index: number) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step) {
    return;
  }
  event.preventDefault();
  const next = (index + step + props.options.length) % props.options.length;
  select(props.options[next].value);
  nextTick(() => root.value?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus());
}

watch(selectedIndex, () => nextTick(measure));
watch(() => props.options, () => nextTick(measure), { deep: true });

// The pill is measured, so anything that changes the segments' size must re-measure it: window and
// container resizes, web fonts arriving, and the text size / font preference (--vk-fs, --vk-font on <html>).
let resizeObserver: ResizeObserver | undefined;
let styleObserver: MutationObserver | undefined;
onMounted(() => {
  measure();
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(root.value);
  }
  styleObserver = new MutationObserver(measure);
  styleObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
  window.addEventListener('resize', measure);
  document.fonts?.addEventListener?.('loadingdone', measure);
});
onUnmounted(() => {
  resizeObserver?.disconnect();
  styleObserver?.disconnect();
  window.removeEventListener('resize', measure);
  document.fonts?.removeEventListener?.('loadingdone', measure);
});
</script>

<template>
  <div ref="root" class="vk-seg" role="radiogroup" :aria-label="label" :style="{ '--vk-seg-n': options.length }">
    <span
      class="vk-seg-pill"
      aria-hidden="true"
      :style="{ left: `${pill.left}px`, width: `${pill.width}px`, opacity: pill.ready ? 1 : 0 }"
    />
    <button
      v-for="(option, index) in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="option.value === modelValue"
      :tabindex="option.value === modelValue ? 0 : -1"
      :class="{ on: option.value === modelValue }"
      @click="select(option.value)"
      @keydown="onKey($event, index)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.vk-seg {
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--vk-seg-n), 1fr);
  height: 42px;
  padding: 3px;
  box-sizing: border-box;
  background: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: var(--vk-radius);
}
.vk-seg button {
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: none;
  color: var(--vk-text-2);
  font: inherit;
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.2s;
}
.vk-seg button.on { color: var(--vk-text); }
.vk-seg button:focus-visible { outline: 2px solid var(--vk-brand); outline-offset: -2px; }
.vk-seg-pill {
  position: absolute;
  top: 3px;
  bottom: 3px;
  border-radius: 7px;
  background: var(--vk-surface-active);
  box-shadow: 0 0 0 1px var(--vk-surface-2);
  transition: left 0.35s var(--vk-ease), width 0.35s var(--vk-ease), opacity 0.2s;
}
@media (max-width: 640px) {
  .vk-seg { height: 44px; }
}
</style>
