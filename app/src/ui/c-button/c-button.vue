<script lang="ts" setup>
import type { RouteLocationRaw } from 'vue-router';
import { useTheme } from './c-button.theme';

const props = withDefaults(
  defineProps<{
    type?: 'default' | 'primary' | 'warning' | 'error';
    variant?: 'basic' | 'text';
    disabled?: boolean;
    round?: boolean;
    circle?: boolean;
    href?: string;
    to?: RouteLocationRaw;
    size?: 'small' | 'medium' | 'large';
  }>(),
  {
    type: 'default',
    variant: 'basic',
    disabled: false,
    round: false,
    circle: false,
    href: undefined,
    to: undefined,
    size: 'medium',
  },
);
const emits = defineEmits(['click']);

const { variant, disabled, round, circle, href, type, to, size: sizeName } = toRefs(props);

function handleClick(event: MouseEvent) {
  if (disabled.value) {
    event.preventDefault();
    return;
  }
  emits('click', event);
}

const theme = useTheme();
const variantTheme = computed(() => theme.value[variant.value][type.value]);
const tag = computed(() => {
  if (href.value) {
    return 'a';
  }
  if (to.value) {
    return 'router-link';
  }
  return 'button';
});
const size = computed(() => theme.value.size[sizeName.value]);
</script>

<template>
  <component
    :is="tag"
    :href="href ?? to"
    :disabled="tag === 'button' ? disabled : undefined"
    :aria-disabled="tag !== 'button' && disabled ? 'true' : undefined"
    class="c-button"
    :class="{ disabled, round, circle }"
    :to="to"
    @click="handleClick"
  >
    <slot />
  </component>
</template>

<style lang="less" scoped>
.c-button {
  line-height: 1;
  font-family: var(--vk-font);
  font-size: v-bind('size.fontSize');
  border: none;
  text-align: center;
  cursor: pointer;
  text-decoration: none;
  height: v-bind('size.height');
  font-weight: 600;
  color: v-bind('variantTheme.textColor');
  padding: 0 14px;
  border-radius: 10px;
  // Colors switch at once: interpolating label and background together can cross
  // through a frame with no contrast (black on blue -> white on darker blue).
  transition: transform var(--vk-motion-fast) var(--vk-motion-ease-out);

  background-color: v-bind('variantTheme.backgroundColor');
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  // outline-offset: 1px;
  &.round {
    border-radius: 100px;
  }

  &.circle {
    border-radius: 50%;
    width: v-bind('size.height');
    padding: 0;
  }

  &:not(.disabled) {
    // Hover feedback only on devices that can actually hover: on touch
    // screens the :hover state would stick after tapping.
    @media (hover: hover) {
      &:hover {
        background-color: v-bind('variantTheme.hover.backgroundColor');
        transform: translateY(-1px);
      }
    }

    &:active {
      color: v-bind('variantTheme.pressed.textColor');
      background-color: v-bind('variantTheme.pressed.backgroundColor');
      transform: scale(0.98);
    }
  }

  &:focus-visible {
    outline: 2px solid var(--vk-brand);
    outline-offset: 2px;
  }

  &.disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

@media (max-width: 640px) {
  .c-button {
    min-width: 44px;
    min-height: 44px;
  }
}
</style>
