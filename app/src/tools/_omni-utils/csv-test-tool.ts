import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { optionDefaults } from '@/virki/templates/option-defaults';

export { registeredTool };

/** For the tests of the tools that came from OmniTools: the registered config, run with its default options. */
function registeredTool(id: string) {
  const config = vkToolConfigs().find((c) => c.id === id)!;
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  return {
    config,
    options: () => config.options.map((o) => [o.key, o.kind, o.default]),
    run: (text: string, opts: Record<string, unknown> = {}) => config.run({ id: 'texto', text }, { ...optionDefaults(config), ...opts }, ctx),
  };
}
