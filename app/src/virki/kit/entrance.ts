import { onUnmounted } from 'vue';
import type { Ref } from 'vue';
import { usePrefsStore } from './prefs.store';

export { useEntrance };

const DONE_AFTER_MS = 2000;

/**
 * The soft entrance of a screen: every `.vk-a` block inside `root` rises in with a delay by order, the icon nods.
 * The CSS animation is only decoration: a timer puts the final class after 2 s, which turns every animation off and
 * leaves everything visible, so nothing stays hidden when no frames are ever painted (hidden tab, embedded pane).
 * With "reduzidas" or "desligadas" nothing is applied at all.
 */
function useEntrance(root: Ref<HTMLElement | null | undefined>) {
  const prefs = usePrefsStore();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function start() {
    const el = root.value;
    clearTimeout(timer);
    if (!el) {
      return;
    }
    el.classList.remove('vk-go-soft', 'vk-go-done');
    if (prefs.motion !== 'completas') {
      return;
    }
    el.querySelectorAll<HTMLElement>('.vk-a').forEach((block, i) => block.style.setProperty('--i', String(i)));
    el.classList.add('vk-go-soft');
    timer = setTimeout(() => {
      el.classList.remove('vk-go-soft');
      el.classList.add('vk-go-done');
    }, DONE_AFTER_MS);
  }

  onUnmounted(() => clearTimeout(timer));
  return { start };
}
