import { onBeforeUpdate, onUpdated } from 'vue';
import type { Ref } from 'vue';

export { useKeepFocus };

/**
 * A run swaps the buttons of a row (run → cancel → download). When the focused one disappears, the browser drops focus on
 * the page, so a keyboard or screen reader user loses their place. This moves it to the row's next action instead (or to
 * the row itself when it has none). Focus that is somewhere else is never taken.
 */
function useKeepFocus(root: Ref<HTMLElement | undefined>, preferred?: string) {
  let had = false;
  onBeforeUpdate(() => {
    had = Boolean(root.value?.contains(document.activeElement));
  });
  onUpdated(() => {
    const el = root.value;
    if (!had || !el) {
      return;
    }
    const active = document.activeElement;
    const lost = !el.contains(active) || active === el || Boolean(active?.matches(':disabled'));
    if (!lost) {
      return;
    }
    const target = (preferred ? el.querySelector<HTMLElement>(preferred) : null) ?? el.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled)');
    if (!target) {
      el.setAttribute('tabindex', '-1');
    }
    (target ?? el).focus({ preventScroll: true });
  });
}
