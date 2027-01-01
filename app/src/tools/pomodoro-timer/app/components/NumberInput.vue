<script setup>
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useStore } from 'vuex';

const props = defineProps({
  id: String,
  label: String,
  min: Number,
  max: Number,
});

const { t } = useI18n();
const store = useStore('pomodoro-store');

const inputValue = ref(store.state[props.id]);

watch(
  () => store.state[props.id],
  (value) => {
    inputValue.value = value;
  },
);

const validationError = computed(() => {
  const value = Number(inputValue.value);
  const valid
    = inputValue.value !== ''
      && inputValue.value !== null
      && Number.isFinite(value)
      && Number.isInteger(value)
      && value >= props.min
      && value <= props.max;
  return valid
    ? ''
    : t('tools.pomodoro-timer.Settings.text.error-invalid-value', { min: props.min, max: props.max });
});

watch(inputValue, (value) => {
  if (validationError.value === '') {
    store.commit('updateTimeSetting', { propName: props.id, propValue: Number(value) });
  }
});
</script>

<template>
  <label :for="id" class="settings-label">{{ label }}</label>
  <input
    :id="id"
    v-model="inputValue"
    type="number"
    :min="min"
    :max="max"
    :aria-invalid="validationError ? 'true' : undefined"
  />
  <span v-if="validationError" class="settings-error" role="alert">{{ validationError }}</span>
</template>

<style scoped>
.settings-error {
  color: #c93232;
  font-size: 0.875rem;
  margin-left: 0.5rem;
}
</style>
