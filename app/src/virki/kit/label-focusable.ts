import type { Directive } from 'vue';

export { vLabelFocusable };

const FOCUSABLE = 'input:not([type="hidden"]):not([type="file"]), textarea, [role="slider"], [tabindex]:not([tabindex="-1"])';

/**
 * Naive UI puts `aria-label` / `aria-labelledby` on the outer wrapper, not on the element the keyboard lands on.
 * `v-label-focusable="labelId"` points every unnamed focusable element inside the component (and the root itself, when it
 * is one) at the field label. One place for every control kind; it keeps working when the component draws more later.
 */
function label(el: HTMLElement, id: string, makeFocusable = false) {
  // Some Naive controls (the colour picker) have no focusable trigger at all: `.trigger` gives its trigger one (the directive goes on a plain wrapper: a component with several roots cannot carry it),
  // so the keyboard can reach it and Enter or Space opens it like a click.
  if (makeFocusable && !el.matches(FOCUSABLE) && !el.querySelector(FOCUSABLE)) {
    const trigger = el.querySelector<HTMLElement>('.n-color-picker-trigger') ?? (el.firstElementChild as HTMLElement | null) ?? el;
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('role', 'button');
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        trigger.click();
      }
    });
  }
  const targets = [...(el.matches(FOCUSABLE) ? [el] : []), ...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
  for (const target of targets) {
    if (!target.getAttribute('aria-label') && !target.getAttribute('aria-labelledby')) {
      target.setAttribute('aria-labelledby', id);
    }
  }
}

const observers = new WeakMap<HTMLElement, MutationObserver>();

const vLabelFocusable: Directive<HTMLElement, string, 'trigger'> = {
  mounted(el, binding) {
    label(el, binding.value, binding.modifiers.trigger);
    if (typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => label(el, binding.value));
      observer.observe(el, { childList: true, subtree: true });
      observers.set(el, observer);
    }
  },
  updated(el, binding) {
    label(el, binding.value, binding.modifiers.trigger);
  },
  unmounted(el) {
    observers.get(el)?.disconnect();
    observers.delete(el);
  },
};
