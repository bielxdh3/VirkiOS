<script setup lang="ts">
import type { VkOption } from '../../kit/define-vk-tool';
import OptionField from './OptionField.vue';

defineProps<{ toolId: string; options: VkOption[]; modelValue: Record<string, unknown> }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: Record<string, unknown>): void }>();
</script>

<template>
  <div class="vk-form">
    <OptionField
      v-for="option in options"
      :key="option.key"
      :tool-id="toolId"
      :option="option"
      :model-value="modelValue[option.key]"
      @update:model-value="emit('update:modelValue', { ...modelValue, [option.key]: $event })"
    />
  </div>
</template>

<style scoped>
.vk-form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 20px;
}
</style>
