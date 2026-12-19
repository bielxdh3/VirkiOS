<script lang="ts" setup>
const props = defineProps<{
  title?: string;
}>();

const { title } = toRefs(props);

</script>

<template>
  <div class="c-card">
    <div v-if="title" class="c-card-title">
      {{ title }}
    </div>
    <slot />
  </div>
</template>

<style lang="less" scoped>
.c-card {
  min-width: 0;
  background-color: var(--vk-surface);
  border: 1px solid var(--vk-border);
  border-radius: 14px;
  padding: 24px;
  color: var(--vk-text);
  transition: border-color var(--vk-motion-fast) var(--vk-motion-ease-out), background-color var(--vk-motion-fast) var(--vk-motion-ease-out);

  &-title {
    font-family: var(--vk-font);
    font-size: 16px;
    font-weight: 500;
    margin-bottom: 16px;
  }
}

</style>
