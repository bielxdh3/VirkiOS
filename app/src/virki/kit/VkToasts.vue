<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import X from '~icons/tabler/x';
import AlertCircle from '~icons/tabler/alert-circle';
import { useToasts } from './toasts';

const { t } = useI18n();
const { toasts, dismiss, undoLast, undoById, setPaused } = useToasts();

const CIRCUMFERENCE = 56.5;

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || target.getAttribute('role') === 'textbox' || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

function onKey(event: KeyboardEvent) {
  // A Latin letter in `key` wins (QWERTZ Ctrl+Y must not undo); `code` only helps layouts where key is not a Latin letter.
  const isZ = /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() === 'z' : event.code === 'KeyZ';
  if (!isZ || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || isTyping(event.target)) {
    return;
  }
  if (undoLast()) {
    event.preventDefault();
  }
}

onMounted(() => document.addEventListener('keydown', onKey));
onUnmounted(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="vk-toasts" role="region" :aria-label="t('toasts.region')" aria-live="polite">
    <div
      v-for="item in toasts"
      :key="item.id"
      class="vk-toast"
      :class="{ 'vk-toast-leaving': item.leaving, 'vk-toast-note': item.kind === 'notice' }"
      data-vk-entrance
      :inert="item.leaving || undefined"
      @mouseenter="setPaused(item.id, true)"
      @mouseleave="setPaused(item.id, false)"
      @focusin="setPaused(item.id, true, 'focus')"
      @focusout="setPaused(item.id, false, 'focus')"
    >
      <template v-if="item.kind === 'undo'">
        <span class="vk-ring" aria-hidden="true">
          <svg width="22" height="22">
            <circle class="vk-ring-bg" cx="11" cy="11" r="9" />
            <circle class="vk-ring-fg" cx="11" cy="11" r="9" :style="{ strokeDashoffset: (CIRCUMFERENCE * item.progress).toFixed(2) }" />
          </svg>
          <b>{{ item.seconds }}</b>
        </span>
        <span class="vk-toast-text">{{ item.label }}</span>
        <!-- Heard as a pause: without it the label and the button name are read as one word. -->
        <span class="vk-sr">&nbsp;</span>
        <button type="button" class="vk-toast-btn" @click="undoById(item.id)">{{ t('toasts.undo') }}</button>
      </template>
      <template v-else>
        <AlertCircle class="vk-toast-icon" :class="`vk-tone-${item.tone}`" aria-hidden="true" />
        <span class="vk-toast-text">{{ item.label }}</span>
        <!-- Heard as a pause: without it the label and the button name are read as one word. -->
        <span class="vk-sr">&nbsp;</span>
        <button type="button" class="vk-toast-btn vk-toast-close" :aria-label="t('toasts.close')" @click="dismiss(item.id)">
          <X aria-hidden="true" />
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.vk-toasts {
  position: fixed;
  /* The layout sets these (ToolRail: 76px, 264px with the rail open); default is past the 248px home sidebar. */
  left: var(--vk-toast-left, 264px);
  bottom: var(--vk-toast-bottom, 20px);
  z-index: 70;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
  pointer-events: none;
}

.vk-toast {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 340px;
  max-width: calc(100vw - var(--vk-toast-left, 264px) - 16px);
  padding: 8px 8px 8px 12px;
  font-size: 13px;
  color: var(--vk-text);
  background: var(--vk-surface-active);
  border: 1px solid var(--vk-surface-2);
  border-radius: 12px;
  box-shadow: 0 10px 30px rgb(0 0 0 / 45%);
  animation: vk-toast-in var(--vk-motion-enter) var(--vk-motion-ease-out);
}

.vk-toast-leaving {
  animation: vk-toast-out var(--vk-motion-leave) var(--vk-motion-ease-in) forwards;
  pointer-events: none;
}

.vk-toast-text {
  flex: 1;
  min-width: 0;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vk-toast-note .vk-toast-text {
  max-width: 320px;
  white-space: normal;
}

.vk-toast-icon {
  flex-shrink: 0;
  font-size: 18px;
  color: var(--vk-brand-text);
}

.vk-toast-icon.vk-tone-warn {
  color: var(--vk-warn);
}

.vk-toast-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 10px;
  font: inherit;
  font-weight: 600;
  color: var(--vk-brand-text);
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--vk-surface-2);
  border-radius: 8px;
}

.vk-toast-btn:hover {
  background: var(--vk-surface);
}

.vk-toast-btn:focus-visible {
  outline: 2px solid var(--vk-brand);
  outline-offset: 2px;
}

.vk-toast-close {
  width: 30px;
  padding: 0;
  color: var(--vk-text-2);
}

.vk-ring {
  position: relative;
  flex-shrink: 0;
  width: 22px;
  height: 22px;
}

.vk-ring svg {
  transform: rotate(-90deg);
}

.vk-ring circle {
  fill: none;
  stroke-width: 2.5;
}

.vk-ring-bg {
  stroke: var(--vk-surface-2);
}

.vk-ring-fg {
  stroke: var(--vk-brand);
  stroke-dasharray: 56.5;
}

.vk-ring b {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 600;
  color: var(--vk-text-2);
}

@keyframes vk-toast-in {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes vk-toast-out {
  to {
    opacity: 0;
    transform: translateY(8px) scale(0.97);
  }
}

@media (max-width: 640px) {
  .vk-toasts {
    right: 12px;
    bottom: 68px;
    left: 12px;
  }

  .vk-toast {
    width: 100%;
    min-width: 0;
    max-width: none;
  }

  .vk-toast-btn {
    min-width: 44px;
    height: 44px;
  }

  .vk-toast-close {
    width: 44px;
  }

  .vk-toast-text,
  .vk-toast-note .vk-toast-text {
    max-width: none;
  }
}
</style>
