import { defineComponent } from 'vue';
import type { VkInput, VkToolConfig } from '../kit/define-vk-tool';
import type { VkItemResult } from '../kit/job-runner';

export { fakeConfig, fakeMessages, deferred };

/** A promise that is settled by hand, so a test decides when a fake run finishes. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const Icon = defineComponent({ render: () => null });

/** A made-up tool for tests: the logic lives in `run`, which tests replace. */
function fakeConfig(extra: Partial<VkToolConfig> = {}): VkToolConfig {
  return {
    id: 'fake',
    template: 'arquivos',
    category: 'PDF',
    icon: Icon,
    source: { original: null, license: 'MIT' },
    accept: { mime: ['application/pdf'], ext: ['.pdf'] },
    options: [{ kind: 'segmented', key: 'nivel', values: ['leve', 'forte'], default: 'leve' }],
    run: async (input: VkInput): Promise<VkItemResult> => ({ id: input.id, status: 'ok', name: `novo-${input.file?.name ?? 'texto'}`, blob: new Blob(['x']), bytesBefore: input.file?.size, bytesAfter: 1 }),
    ...extra,
  };
}

const fakeMessages = {
  tools: {
    fake: {
      title: 'Ferramenta falsa',
      description: 'Só para teste.',
      action: 'Processar',
      running: 'Processando',
      kind: 'PDF',
      input: { label: 'Texto de entrada', placeholder: 'Digite aqui' },
      output: { label: 'Resultado' },
      options: { nivel: { label: 'Nível', values: { leve: 'Leve', forte: 'Forte' } }, extra: { label: 'Outro arquivo' } },
      errors: {
        quebrado: { what: 'o arquivo está quebrado.', todo: 'baixe de novo.' },
        opcao: { tag: 'confira o nível', what: 'o nível está errado.', todo: 'escolha outro nível.' },
      },
    },
  },
};
