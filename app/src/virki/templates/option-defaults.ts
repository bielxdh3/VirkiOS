import type { VkOption, VkToolConfig } from '../kit/define-vk-tool';

export { optionDefaults, optionDefault, allOptions };

/** The starting value of one option: its default, else the first of its values, else a neutral one for its kind. */
function optionDefault(o: VkOption): unknown {
  if (o.default !== undefined) {
    return o.default;
  }
  if ('values' in o) {
    return o.values[0];
  }
  return o.kind === 'toggle' || o.kind === 'checkbox' ? false : o.kind === 'range' ? o.min : '';
}

/** Main and advanced options of a tool, in one list. */
const allOptions = (config: VkToolConfig): VkOption[] => [...config.options, ...(config.advanced ?? []).flatMap((g) => g.options)];

function optionDefaults(config: VkToolConfig): Record<string, unknown> {
  return Object.fromEntries(allOptions(config).map((o) => [o.key, optionDefault(o)]));
}
