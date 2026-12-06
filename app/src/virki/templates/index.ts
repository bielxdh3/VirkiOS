import { defineComponent, h } from 'vue';
import type { Component } from 'vue';
import type { VkToolConfig } from '../kit/define-vk-tool';

export { templateFor };

const Pending = defineComponent({ name: 'VkTemplatePending', render: () => null });

/** The screen of a Virki tool: the template named in its config, filled with that config. Other templates come in later steps. */
function templateFor(config: VkToolConfig): () => Promise<Component> {
  return async () => {
    const loaders: Partial<Record<VkToolConfig['template'], () => Promise<{ default: Component }>>> = {
      texto: () => import('./TemplateTexto.vue'),
      arquivos: () => import('./TemplateArquivos.vue'),
      juntar: () => import('./TemplateJuntar.vue'),
      paginas: () => import('./TemplatePaginas.vue'),
      visual: () => import('./TemplateVisual.vue'),
      dados: () => import('./TemplateDados.vue'),
      visualizador: () => import('./TemplateVisualizador.vue'),
    };
    const loaded = await loaders[config.template]?.();
    const Template = loaded?.default ?? Pending;
    return defineComponent({ name: `VkTool_${config.id}`, setup: () => () => h(Template, { config }) });
  };
}
