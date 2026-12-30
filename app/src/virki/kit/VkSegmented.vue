<script setup lang="ts">
// `label` names the group for assistive tech, so it is required.
const props = defineProps<{ modelValue: string; options: { value: string; label: string }[]; label: string }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();

const root = ref<HTMLElement>();
const pill = ref({ left: 0, width: 0, ready: false });
// The pill is placed without a transition the first time, so it never slides in from the left on mount.
const animate = ref(false);

// An unknown modelValue falls back to the first option (pill and tab stop agree).
const selectedIndex = computed(() => Math.max(0, props.options.findIndex((o) => o.value === props.modelValue)));

function measure() {
  const el = root.value?.querySelectorAll<HTMLElement>('[role="radio"]')[selectedIndex.value];
  if (el) {
    const first = !pill.value.ready;
    pill.value = { left: el.offsetLeft, width: el.offsetWidth, ready: true };
    if (first) {
      // enable the transition only after the first position has been committed to the DOM
      nextTick(() => nextTick(() => (animate.value = true)));
    }
  }
}

function select(value: string) {
  emit('update:modelValue', value);
}

function onKey(event: KeyboardEvent, index: number) {
  const last = props.options.length - 1;
  const next = { ArrowRight: (index + 1) % (last + 1), ArrowDown: (index + 1) % (last + 1), ArrowLeft: (index + last) % (last + 1), ArrowUp: (index + last) % (last + 1), Home: 0, End: last }[event.key];
  if (next === undefined) {
    return;
  }
  event.preventDefault();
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
  <div ref="root" class="vk-seg" :class="{ animate }" role="radiogroup" :aria-label="label" :style="{ '--vk-seg-n': options.length }">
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
      :tabindex="index === selectedIndex ? 0 : -1"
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
  min-height: 42px;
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
  padding: 4px;
  border: 0;
  border-radius: 7px;
  background: none;
  color: var(--vk-text-2);
  font: inherit;
  font-size: 13px;
  /* A long label wraps: unwrapped it spills over its neighbour and takes that neighbour's clicks. */
  line-height: 1.2;
  text-align: center;
  overflow-wrap: anywhere;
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
}
.vk-seg.animate .vk-seg-pill {
  transition: left 0.35s var(--vk-ease), width 0.35s var(--vk-ease);
}
@media (max-width: 640px) {
  .vk-seg { min-height: 44px; }
}
</style>
