<script setup lang="ts">
import type { VkOption } from '../../kit/define-vk-tool';
import OptionField from './OptionField.vue';

const props = defineProps<{ toolId: string; options: VkOption[]; modelValue: Record<string, unknown> }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: Record<string, unknown>): void }>();

function update(option: VkOption, value: unknown) {
  // A click on the value already chosen also lands here: it must not undo what was typed in the other options.
  const linked = value === props.modelValue[option.key] ? undefined : option.sets?.(value as never);
  emit('update:modelValue', { ...props.modelValue, [option.key]: value, ...linked });
}
</script>

<template>
  <div class="vk-form">
    <OptionField
      v-for="option in options"
      :key="option.key"
      :tool-id="toolId"
      :option="option"
      :model-value="modelValue[option.key]"
      @update:model-value="update(option, $event)"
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
