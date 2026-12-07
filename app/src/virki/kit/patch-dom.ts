import type { Directive } from 'vue';

export { vPatchDom };

const observers = new WeakMap<HTMLElement, MutationObserver>();
type Patch = (el: HTMLElement) => void;

/**
 * Runs `patch(el)` after the component has drawn, and again when it redraws. For the roles and names that Naive UI has no
 * prop for (inner buttons, the select trigger). The patch only sets attributes, which never triggers it again.
 */
const vPatchDom: Directive<HTMLElement, Patch> = {
  mounted(el, binding) {
    binding.value(el);
    const observer = new MutationObserver(() => binding.value(el));
    observer.observe(el, { childList: true, subtree: true });
    observers.set(el, observer);
  },
  updated(el, binding) {
    binding.value(el);
  },
  unmounted(el) {
    observers.get(el)?.disconnect();
    observers.delete(el);
  },
};
