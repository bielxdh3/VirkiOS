import { h } from 'vue';
import type { VNodeChild } from 'vue';

export { renderSecondaryLabel };
export type { SecondaryOption };

interface SecondaryOption {
  label?: string | number;
  /** Quieter text shown at the right of the option, e.g. "recomendado" or an estimated size. */
  secondary?: string;
}

/** `render-label` for n-select: the label on the left and a secondary text on the right. */
function renderSecondaryLabel(option: SecondaryOption): VNodeChild {
  return h('div', { class: 'vk-opt' }, [h('span', String(option.label ?? '')), option.secondary ? h('small', option.secondary) : null]);
}
