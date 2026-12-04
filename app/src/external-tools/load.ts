import type { Component } from 'vue';

/**
 * Menu de um sub-app (BentoPDF em /pdf/, e os proximos): um JSON por sub-app em src/external-tools/.
 * Cada ferramenta vira um card normal do it-tools que abre a rota do sub-app (navegacao completa,
 * ja que o sub-app e outra aplicacao servida na mesma origem).
 */
export interface SubAppTool {
  name: string;
  description?: string;
  /** Rota absoluta na origem, dentro do prefixo do sub-app (ex.: /pdf/merge-pdf). */
  path: string;
  keywords?: string[];
  category: string;
  /** Path de uma ferramenta nativa do it-tools que esta substitui (ela sai do menu, o codigo fica). */
  replaces?: string;
}

export interface SubAppMenu {
  /** Prefixo do sub-app, com barras (ex.: /pdf/). Usado pelo nginx e pelo service worker. */
  prefix: string;
  tools: SubAppTool[];
}

export interface ExternalSubAppTool {
  name: string;
  description: string;
  path: string;
  keywords: string[];
  category: string;
  isNew: false;
  externalUrl: string;
  icon: Component;
  component: () => Promise<Component>;
}

export function loadSubAppTools(
  menus: SubAppMenu[],
  extras: { icon: Component; component: () => Promise<Component> },
): { tools: ExternalSubAppTool[]; replacedPaths: Set<string> } {
  const tools: ExternalSubAppTool[] = [];
  const replacedPaths = new Set<string>();
  const seenPaths = new Set<string>();

  for (const { prefix, tools: menuTools } of menus) {
    for (const tool of menuTools) {
      if (!tool.path.startsWith(prefix)) {
        throw new Error(`external tool "${tool.name}": path ${tool.path} is outside the sub-app prefix ${prefix}`);
      }
      if (seenPaths.has(tool.path)) {
        throw new Error(`external tool "${tool.name}": duplicated path ${tool.path}`);
      }
      seenPaths.add(tool.path);
      if (tool.replaces) {
        replacedPaths.add(tool.replaces);
      }
      tools.push({
        name: tool.name,
        description: tool.description ?? '',
        path: tool.path,
        keywords: tool.keywords ?? [],
        category: tool.category,
        isNew: false,
        externalUrl: tool.path,
        ...extras,
      });
    }
  }

  return { tools, replacedPaths };
}

/**
 * Regex do denylist de navegacao do service worker para um prefixo de sub-app: casa o prefixo com e sem a
 * barra final (`/pdf`, `/pdf/`, `/pdf?x`, `/pdf/merge-pdf`), mas nao rotas nativas parecidas (`/pdf-concat`).
 */
export function subAppNavigationDenylist(prefix: string): RegExp {
  const base = prefix.replace(/\/+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${base}(?:/|$|\\?)`);
}
