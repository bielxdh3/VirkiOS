import { defineComponent, h } from 'vue';
import type { Component } from 'vue';
import type { VkToolConfig } from '../kit/define-vk-tool';

export { templateFor };

/** The screen of a Virki tool: the template named in its config, filled with that config. A complete Record: a new template name without a screen fails at compile time. */
function templateFor(config: VkToolConfig): () => Promise<Component> {
  return async () => {
    const loaders: Record<VkToolConfig['template'], () => Promise<{ default: Component }>> = {
      texto: () => import('./TemplateTexto.vue'),
      arquivos: () => import('./TemplateArquivos.vue'),
      juntar: () => import('./TemplateJuntar.vue'),
      paginas: () => import('./TemplatePaginas.vue'),
      visual: () => import('./TemplateVisual.vue'),
      dados: () => import('./TemplateDados.vue'),
      visualizador: () => import('./TemplateVisualizador.vue'),
    };
    const Template = (await loaders[config.template]()).default;
    return defineComponent({ name: `VkTool_${config.id}`, setup: () => () => h(Template, { config }) });
  };
}
