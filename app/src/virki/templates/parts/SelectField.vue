<script setup lang="ts">
import type { SelectGroupOption, SelectOption } from 'naive-ui';
import { vPatchDom } from '../../kit/patch-dom';

// n-select ships without ARIA: this gives it the combobox / listbox / option pattern, without changing how it looks.
const props = defineProps<{ labelId: string; value: string; options: { value: string; label: string }[] }>();
const emit = defineEmits<{ (e: 'update:value', value: string): void }>();

const listId = `${props.labelId}-list`;
const optionId = (value: unknown) => `${props.labelId}-opt-${props.options.findIndex((o) => o.value === value)}`;
const open = ref(false);
const active = ref('');

const nodeProps = (option: SelectOption | SelectGroupOption) => {
  const { value } = option as SelectOption;
  return { id: optionId(value), role: 'option', 'aria-selected': value === props.value };
};

// The menu is drawn elsewhere in the page and marks the option under the keyboard with a class only.
let observer: MutationObserver | undefined;
function follow() {
  observer?.disconnect();
  const list = open.value ? document.getElementById(listId) : null;
  if (!list) {
    active.value = '';
    return;
  }
  const read = () => (active.value = list.querySelector('.n-base-select-option--pending')?.id ?? '');
  observer = new MutationObserver(read);
  observer.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  read();
}
watch(open, () => nextTick(follow), { flush: 'post' });
onUnmounted(() => observer?.disconnect());

// Reads `open` and `active` on every call, so the directive's `updated` hook keeps the trigger current.
const patch = computed(() => {
  const expanded = open.value;
  const current = active.value;
  return (root: HTMLElement) => {
    const trigger = root.querySelector<HTMLElement>('.n-base-selection-label');
    if (!trigger) {
      return;
    }
    const set = (name: string, value: string | false) => (value ? trigger.setAttribute(name, value) : trigger.removeAttribute(name));
    set('role', 'combobox');
    set('aria-haspopup', 'listbox');
    set('aria-expanded', String(expanded));
    set('aria-controls', expanded && listId);
    set('aria-activedescendant', expanded && current);
    set('aria-labelledby', props.labelId);
    // The spinner's placeholder calls itself an image named "loading" even when nothing loads.
    root.querySelector('.n-base-loading')?.setAttribute('aria-hidden', 'true');
  };
});
</script>

<template>
  <div v-patch-dom="patch">
    <n-select
      :value="value"
      :options="options"
      :virtual-scroll="false"
      :node-props="nodeProps"
      :menu-props="{ id: listId, role: 'listbox', 'aria-labelledby': labelId }"
      @update:show="open = $event"
      @update:value="emit('update:value', $event)"
    />
  </div>
</template>
