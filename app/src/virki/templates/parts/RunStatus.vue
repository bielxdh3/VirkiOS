<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const props = defineProps<{
  busy: boolean;
  /** How far a long run is, said instead of "started" once it is known. */
  progress?: string;
  /** What is being downloaded before the run can start. */
  loading?: string;
  /** A result for the current input and options is on screen. */
  done: boolean;
  /** The plain-language explanation of what failed. */
  error?: { what: string; todo: string } | null;
  /** Said after "result ready", e.g. how many files failed. */
  notes?: string[];
  /** Tools that run by themselves: no "started" on every change, and a standing error is not repeated. */
  live?: boolean;
}>();
const { t } = useI18n();

const status = computed(() => {
  if (props.loading) {
    return props.loading;
  }
  if (props.busy) {
    return props.live ? '' : props.progress || t('vkParts.status.running');
  }
  return [props.done ? t('vkParts.status.ready') : '', ...(props.notes ?? [])].filter(Boolean).join(' ');
});
// Emptied while a run is going, so the same failure is announced again the next time.
const alert = computed(() => {
  if (!props.error || (props.busy && !props.live)) {
    return '';
  }
  return `${t('vkParts.why.what')} ${props.error.what} ${t('vkParts.why.todo')} ${props.error.todo}`;
});
</script>

<template>
  <!-- Both regions are in the page from the start and only their text changes: a region added together with its text is often not read. -->
  <div class="vk-sr" role="status" aria-live="polite" aria-atomic="true" data-test="run-status">{{ status }}</div>
  <div class="vk-sr" role="alert" data-test="run-alert">{{ alert }}</div>
</template>
