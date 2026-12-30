<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import AlertTriangle from '~icons/tabler/alert-triangle';
import VkSegmented from '../../kit/VkSegmented.vue';
import { vLabelFocusable } from '../../kit/label-focusable';
import { vPatchDom } from '../../kit/patch-dom';
import type { VkOption } from '../../kit/define-vk-tool';
import SelectField from './SelectField.vue';

const props = defineProps<{ toolId: string; option: VkOption; modelValue: unknown }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: unknown): void }>();

const { t, te } = useI18n();
const base = computed(() => `tools.${props.toolId}.options.${props.option.key}`);
const uid = useId();
const labelId = `vk-opt-${uid}`;
const label = computed(() => t(`${base.value}.label`));

// Every value needs its own text (the i18n test of defineVkTool requires it), so there is no raw-value fallback.
const valueLabel = (value: string) => t(`${base.value}.values.${value}`);
const choices = computed(() => ('values' in props.option ? props.option.values.map((v) => ({ value: v, label: valueLabel(v) })) : []));

// The hint under the field: one per value (`hints.<value>`) or a single one (`hint`). Only the text swaps.
const hintFor = (value: unknown) => {
  const byValue = `${base.value}.hints.${String(value)}`;
  if (te(byValue)) {
    return t(byValue);
  }
  return te(`${base.value}.hint`) ? t(`${base.value}.hint`) : '';
};
const hint = computed(() => hintFor(props.modelValue));
const hintId = `${labelId}-hint`;

// A screen reader gets the hint as the field's description. It is announced only when choosing another value changes it:
// a live region around the visible text also spoke every hint on opening, when the language file arrived.
const announced = ref('');
watch(() => props.modelValue, (value, old) => {
  const next = hintFor(value);
  if (next !== hintFor(old)) {
    announced.value = next;
  }
});
const warn = computed(() => {
  try {
    return Boolean(props.option.warnWhen?.(props.modelValue as never));
  }
  catch (_) {
    return false;
  }
});

const placeholder = computed(() => (te(`${base.value}.placeholder`) ? t(`${base.value}.placeholder`) : ''));
const set = (value: unknown) => emit('update:modelValue', value);
// The Portuguese hints write "0,5". Without this the field takes it and then silently goes back to the old number.
const parseNumber = (text: string) => (text.trim() === '' ? null : Number(text.replace(',', '.')));
// A custom `parse` makes Naive wait for blur before it hands the number over. Until then the run button stayed
// disabled, and Tab from the last option went past it. Half-typed text ("1,", "1.0", "-") and numbers outside the
// limits are left to the field.
function typed(event: Event) {
  const text = (event.target as HTMLInputElement).value.trim().replace(',', '.');
  const number = text === '' ? null : Number(text);
  const { min = -Infinity, max = Infinity } = props.option as { min?: number; max?: number };
  if (number === null || (String(number) === text && number >= min && number <= max)) {
    set(number);
  }
}
const str = computed(() => (props.modelValue == null ? '' : String(props.modelValue)));
const file = ref<HTMLInputElement>();
const second = computed(() => (props.modelValue instanceof File ? props.modelValue.name : ''));
const inline = computed(() => ['toggle', 'checkbox'].includes(props.option.kind));

// Naive's slider only answers the arrow keys; Home and End are part of the slider keyboard pattern.
function sliderEnds(event: KeyboardEvent) {
  const { min, max } = props.option as { min: number; max: number };
  if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    set(event.key === 'Home' ? min : max);
  }
}

// ---- names Naive UI has no prop for ----
// Its icons are decoration: without this they are read as unnamed graphics.
const hideIcons = (root: HTMLElement) => root.querySelectorAll('svg').forEach((svg) => svg.setAttribute('aria-hidden', 'true'));
// Ties the hint to whatever the keyboard lands on; a description already there (the chosen second file) is kept.
const CONTROLS = 'input:not([type="hidden"]):not([type="file"]), textarea, [role="combobox"], [role="radiogroup"], [role="slider"], [role="switch"], [role="checkbox"]';
const patchField = computed(() => {
  const id = hint.value ? hintId : '';
  return (root: HTMLElement) => {
    hideIcons(root);
    root.querySelectorAll(CONTROLS).forEach((control) => {
      const current = control.getAttribute('aria-describedby');
      if (current && current !== hintId) {
        return;
      }
      if (id) {
        control.setAttribute('aria-describedby', id);
      }
      else {
        control.removeAttribute('aria-describedby');
      }
    });
  };
});
const patchNumber = computed(() => {
  const value = props.modelValue;
  const { min, max } = props.option as { min?: number; max?: number };
  return (root: HTMLElement) => {
    const input = root.querySelector('input');
    input?.setAttribute('role', 'spinbutton');
    for (const [name, number] of [['aria-valuenow', value], ['aria-valuemin', min], ['aria-valuemax', max]] as const) {
      if (typeof number === 'number') {
        input?.setAttribute(name, String(number));
      }
      else {
        input?.removeAttribute(name);
      }
    }
    // Naive draws "minus" first, then "plus"; neither has text.
    const [less, more] = root.querySelectorAll('button');
    less?.setAttribute('aria-label', t('vkParts.field.decrease', { label: label.value }));
    more?.setAttribute('aria-label', t('vkParts.field.increase', { label: label.value }));
  };
});
// The eye that shows a password is a bare <div>: make it a button the keyboard can reach.
const patchPassword = (root: HTMLElement) => {
  const eye = root.querySelector<HTMLElement>('.n-input__eye');
  if (!eye) {
    return;
  }
  eye.setAttribute('role', 'button');
  eye.setAttribute('tabindex', '0');
  eye.setAttribute('aria-label', t('vkParts.field.showPassword'));
  eye.setAttribute('aria-pressed', String(root.querySelector('input')?.type === 'text'));
  eye.onkeydown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      eye.click();
    }
  };
};
// The date field takes focus on a wrapper, which needs a role to be allowed a name.
const patchDate = (root: HTMLElement) => root.querySelector('.n-input')?.setAttribute('role', 'group');
</script>

<template>
  <div v-patch-dom="patchField" class="vk-field" :data-kind="option.kind">
    <div v-if="!inline" :id="labelId" class="vk-field-label">{{ label }}</div>
    <!-- A switch has no visible label of its own: this one is read, not shown. -->
    <span v-else-if="option.kind === 'toggle'" :id="labelId" class="vk-sr">{{ label }}</span>

    <n-input v-if="option.kind === 'text'" :value="str" :placeholder="placeholder" v-label-focusable="labelId" @update:value="set" />
    <n-input v-else-if="option.kind === 'textarea'" type="textarea" :value="str" :placeholder="placeholder" v-label-focusable="labelId" @update:value="set" />
    <div v-else-if="option.kind === 'password'" v-patch-dom="patchPassword"><n-input type="password" show-password-on="click" :value="str" :placeholder="placeholder" v-label-focusable="labelId" @update:value="set" /></div>
    <n-input v-else-if="option.kind === 'pageRange' || option.kind === 'timeRange' || option.kind === 'rows'" :value="str" :placeholder="placeholder" v-label-focusable="labelId" @update:value="set" />
    <div v-else-if="option.kind === 'number'" v-patch-dom="patchNumber" class="vk-field-row" @input="typed">
      <n-input-number :value="(modelValue as number | null) ?? null" :parse="parseNumber" :placeholder="placeholder" :min="option.min" :max="option.max" :step="option.step" v-label-focusable="labelId" @update:value="set" />
      <span v-if="option.unit" class="vk-unit">{{ option.unit }}</span>
    </div>
    <SelectField v-else-if="option.kind === 'select'" :label-id="labelId" :value="str" :options="choices" @update:value="set" />
    <VkSegmented v-else-if="option.kind === 'segmented'" :model-value="str" :options="choices" :label="label" @update:model-value="set" />
    <n-slider v-else-if="option.kind === 'range'" v-label-focusable="labelId" :value="Number(modelValue ?? option.min)" :min="option.min" :max="option.max" :step="option.step ?? 1" @update:value="set" @keydown="sliderEnds" />
    <div v-else-if="option.kind === 'color'" v-label-focusable.trigger="labelId"><n-color-picker :value="str || null" :show-alpha="false" @update:value="set" /></div>
    <div v-else-if="option.kind === 'datetime'" v-patch-dom="patchDate"><n-date-picker v-label-focusable="labelId" type="datetime" :value="typeof modelValue === 'number' ? modelValue : null" :placeholder="placeholder" @update:value="set" /></div>
    <div v-else-if="option.kind === 'secondFile'" class="vk-field-row">
      <n-button :aria-labelledby="`${labelId} ${labelId}-choose`" :aria-describedby="`${labelId}-file`" @click="file?.click()"><span :id="`${labelId}-choose`">{{ t('vkParts.field.chooseFile') }}</span></n-button>
      <span :id="`${labelId}-file`" class="vk-unit">{{ second || t('vkParts.field.noFile') }}</span>
      <input ref="file" type="file" :accept="option.accept" class="vk-hidden" tabindex="-1" aria-hidden="true" @change="set(($event.target as HTMLInputElement).files?.[0] ?? null)">
    </div>
    <n-switch v-else-if="option.kind === 'toggle'" :value="Boolean(modelValue)" v-label-focusable="labelId" @update:value="set" />
    <n-checkbox v-else-if="option.kind === 'checkbox'" :checked="Boolean(modelValue)" @update:checked="set">{{ label }}</n-checkbox>

    <div v-if="hint" :id="hintId" class="vk-hint" :class="{ 'vk-hint-warn': warn }">
      <AlertTriangle v-if="warn" aria-hidden="true" />
      <!-- The current hint is always in the DOM; only the entrance is a CSS keyframe (never a Transition that waits for frames). -->
      <span :key="hint" class="vk-hint-text">{{ hint }}</span>
    </div>
    <span class="vk-sr" aria-live="polite">{{ announced }}</span>
  </div>
</template>

<style scoped>
.vk-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.vk-field-label {
  font-size: 12.5px;
  color: var(--vk-text-2);
}

.vk-field-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.vk-unit {
  font-size: 13px;
  color: var(--vk-text-2);
}

.vk-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
}

.vk-hint {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  font-size: 12px;
  line-height: 1.45;
  color: var(--vk-text-2);
  transition: color 0.25s;
}

.vk-hint-warn {
  color: var(--vk-warn);
}

.vk-hint svg {
  flex-shrink: 0;
  margin-top: 1px;
}

@keyframes vk-hint-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.vk-hint-text {
  animation: vk-hint-in 0.35s var(--vk-ease);
}

@media (max-width: 640px) {
  .vk-field :deep(.n-input),
  .vk-field :deep(.n-base-selection),
  .vk-field :deep(.n-button) {
    min-height: 44px;
  }
}
</style>
