# UI Console do Virki OS: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a cara do portal (`app/`) pela direção Console: barra lateral com categorias coloridas e subcategorias, home com barra de comando e recentes agrupados, cabeçalho de ferramenta único, logo e cores do Virki OS.

**Architecture:** Uma camada de taxonomia (`src/virki/taxonomy.ts`) classifica qualquer ferramenta (nativa ou de sub-app) em categoria e subcategoria nossas, sem editar os 495 `index.ts` do upstream. Componentes novos em `src/virki/` substituem a barra lateral, a home e o cabeçalho de ferramenta; o resto do it-tools (rotas, command palette, ferramentas) continua igual.

**Tech Stack:** Vue 3, Vite, Naive UI, Pinia, vitest + @vue/test-utils, @fontsource (fontes locais). pnpm só dentro do Docker (nunca `pnpm install` direto no Windows).

**Spec:** `docs/design/console.md`

## Global Constraints

- Cores: fundo #0E0F14, barra lateral #121319, superfície #16181F, superfície ativa #1D2029, borda #23262E, texto #E8EAED, secundário #9AA0AA, marca #4FA8FF.
- Categorias e cores: PDF #FF6B5E, Vídeo e áudio #B48CFF, Imagem #FF9F5A, Texto #FFB547, Dev e dados #7CE38B, Cripto #FF7AB6, Rede #3DD6D0, IA local #F5D04C. Nenhuma categoria usa azul.
- Fundo do ícone de categoria: a cor da categoria a 16% de opacidade.
- Fontes: Inter (interface, 14 px base) e JetBrains Mono (contagens, atalhos, comando), servidas localmente via @fontsource; nenhuma requisição ao Google Fonts.
- Barra lateral 248 px; abaixo de 900 px vira gaveta.
- Textos da interface em português do Brasil.
- Nenhuma tela dos projetos de origem é exposta como interface nossa; sub-apps continuam abrindo por `externalUrl`.
- Ícones de traço 2 px, 24×24, de um conjunto único (Tabler, já no projeto via `~icons/tabler/*`).
- Commits com um único trailer `Co-Authored-By` do modelo que escreveu.

## Decisão pendente do Owner

O spec lista 8 categorias, mas o upstream tem ferramentas de cálculo e conversão (Converters, Physics, Datetime, Maths, Measurement, Finance, Gaming, Generators; cerca de 100). O plano cria uma 9ª categoria, **Calculadoras e conversores**, cor #9AA0AA (neutra, não conflita com as demais). Se o Owner preferir outra solução, só a tabela da Task 1 muda.

## Review Focus

- Ferramenta com categoria desconhecida (nova no upstream ou JSON de sub-app): deve cair em Dev e dados / Outros, nunca sumir do menu nem quebrar o build.
- Ferramenta favoritada ou recente que deixou de existir (removida ou substituída por `replaces`): some da lista sem erro.
- `localStorage` indisponível ou com JSON corrompido na chave de recentes: a home abre com recentes vazios.
- Abrir uma ferramenta de sub-app (navegação completa para `/pdf/...`) também registra em recentes antes de sair.
- Tela estreita (< 900 px): a barra lateral não cobre o conteúdo sem ação do usuário.

---

### Task 1: Taxonomia (categorias, subcategorias, classificação)

**Files:**
- Create: `app/src/virki/taxonomy.ts`
- Test: `app/src/virki/taxonomy.test.ts`

**Interfaces:**
- Produces:
  - `type CategoryId = 'pdf' | 'midia' | 'imagem' | 'texto' | 'dev' | 'cripto' | 'rede' | 'ia' | 'calc'`
  - `interface VirkiCategory { id: CategoryId; label: string; color: string; icon: string /* nome Tabler, ex. 'file-type-pdf' */ }`
  - `const CATEGORIES: VirkiCategory[]` (na ordem da barra lateral: pdf, midia, imagem, texto, dev, cripto, rede, ia, calc)
  - `interface Classified { category: CategoryId; subcategory: string }`
  - `function classify(tool: { path: string; category: string }): Classified`
  - `function groupByTaxonomy<T extends { path: string; category: string }>(tools: T[]): Map<CategoryId, Map<string, T[]>>`

Mapeamento de categoria upstream → nossa (subcategoria = segunda coluna):

| Upstream | Categoria | Subcategoria |
|---|---|---|
| PDF | pdf | por regra de path (abaixo) |
| YouTube | midia | YouTube |
| Images | imagem | Editar e converter |
| Barcodes | imagem | Códigos de barras e QR |
| Text | texto | Texto |
| Markdown | texto | Markdown |
| JSON, XML, YAML, TOML | dev | o próprio nome |
| Data | dev | Dados |
| Development, Default | dev | Desenvolvimento |
| Docker | dev | Docker |
| Web | dev | Web |
| Cheatsheets | dev | Colas |
| Automation | dev | Automação |
| Crypto | cripto | Criptografia |
| Forensic | cripto | Forense |
| Network | rede | Rede |
| Audio e IA | ia | Transcrição |
| Converters | calc | Conversores |
| Datetime | calc | Data e hora |
| Maths, Finance | calc | Matemática e finanças |
| Physics, Measurement | calc | Física e medidas |
| Generators, Gaming | calc | Geradores |
| (qualquer outra) | dev | Outros |

Subcategorias de PDF por regex no path (primeira que casar; senão "Outros"):
1. `Segurança`: `/encrypt|decrypt|protect|unlock|password|redact|sanitiz|permission/`
2. `OCR e texto`: `/ocr|text|extract-text/`
3. `Editar e assinar`: `/edit|sign|annotat|watermark|form|stamp|header|footer|number/`
4. `Converter`: `/-to-|to-pdf|pdf-to|convert/`
5. `Organizar`: `/merge|split|rotate|reorder|organiz|delete|remove-page|extract|crop|compress/`

- [ ] **Step 1: Write the failing test** em `taxonomy.test.ts`:
  - `classify({ path: '/pdf/merge-pdf', category: 'PDF' })` → `{ category: 'pdf', subcategory: 'Organizar' }`
  - `classify({ path: '/pdf/encrypt', category: 'PDF' })` → subcategoria `Segurança`
  - `classify({ path: '/pdf/pdf-to-word', category: 'PDF' })` → `Converter`
  - `classify({ path: '/json-prettify', category: 'JSON' })` → `{ category: 'dev', subcategory: 'JSON' }`
  - `classify({ path: '/x', category: 'Categoria Nova' })` → `{ category: 'dev', subcategory: 'Outros' }`
  - `classify({ path: '/whisper/', category: 'Audio e IA' })` → `{ category: 'ia', subcategory: 'Transcrição' }`
  - `CATEGORIES` tem 9 itens, ids únicos, e nenhuma `color` é `#4FA8FF`.
  - `groupByTaxonomy` de 3 ferramentas (2 PDF Organizar, 1 JSON) → `get('pdf').get('Organizar').length === 2`.
- [ ] **Step 2: Run test to verify it fails** — `pnpm vitest run src/virki/taxonomy.test.ts` dentro do estágio de build do `app/Dockerfile` (mesmo jeito das fases anteriores; nunca `pnpm install` direto no Windows). Expected: FAIL, módulo não existe.
- [ ] **Step 3: Implement** `taxonomy.ts` com as tabelas acima como constantes.
- [ ] **Step 4: Run test to verify it passes.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): taxonomia de categorias e subcategorias do Virki OS`.

### Task 2: Tokens, tema e fontes locais

**Files:**
- Create: `app/src/virki/tokens.css` (variáveis CSS `--vk-bg`, `--vk-sidebar`, `--vk-surface`, `--vk-surface-active`, `--vk-border`, `--vk-text`, `--vk-text-2`, `--vk-brand`, com os valores das Global Constraints)
- Modify: `app/src/themes.ts` (`darkThemeOverrides.common`: `primaryColor` #4FA8FF, hover #6EB6FF, pressed #2F8BE6, `bodyColor` #0E0F14; fonte `fontFamily` 'Inter, system-ui, sans-serif', `fontFamilyMono` "'JetBrains Mono', monospace")
- Modify: `app/src/main.ts` (importar `@fontsource/inter/{400,500,600,700}.css`, `@fontsource/jetbrains-mono/{400,500,700}.css`, `./virki/tokens.css`; forçar tema escuro por padrão)
- Modify: `app/package.json` (deps `@fontsource/inter`, `@fontsource/jetbrains-mono`; lockfile atualizado dentro do Docker)
- Test: `app/src/virki/theme.test.ts`

**Interfaces:**
- Produces: variáveis CSS `--vk-*` usadas por todos os componentes seguintes.

- [ ] **Step 1: Write the failing test**: `darkThemeOverrides.common.primaryColor` começa com `#4FA8FF` (case-insensitive) e `bodyColor === '#0E0F14'`; `tokens.css` (lido com `fs`) contém `--vk-brand: #4FA8FF`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** (instalar deps com `pnpm add` dentro do container e commitar `pnpm-lock.yaml`).
- [ ] **Step 4: Run, expect PASS.** Também: `grep -r "fonts.googleapis" app/src app/index.html` sem resultado.
- [ ] **Step 5: Commit** `feat(ui): tokens, tema escuro azul e fontes locais`.

### Task 3: Recentes

**Files:**
- Create: `app/src/virki/recent.store.ts`
- Modify: `app/src/router.ts` (chamar `recordVisit` antes do `window.location.assign` dos sub-apps e num `router.afterEach` para rotas com `meta.isTool`)
- Test: `app/src/virki/recent.store.test.ts`

**Interfaces:**
- Produces: `useRecentTools()` (Pinia) com `recentPaths: Ref<string[]>`, `recordVisit(path: string): void`, `recentTools: ComputedRef<ToolWithCategory[]>`. Chave localStorage `virkiRecentTools`, máximo 12, mais recente primeiro, sem duplicatas.

- [ ] **Step 1: Write the failing test**: visitar a, b, a → `['a','b']`; 13 visitas distintas → 12 itens; path inexistente em `tools` some de `recentTools`; localStorage com `"{quebrado"` → `recentPaths` vazio sem lançar.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** (usar `useStorage` do vueuse com serializer que devolve `[]` em erro de parse).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(ui): histórico de ferramentas recentes`.

### Task 4: Barra lateral

**Files:**
- Create: `app/src/virki/CategoryIcon.vue` (props `category: CategoryId`, `size: 26 | 30 | 34`, `solid?: boolean`; quadrado arredondado com fundo 16% ou cor cheia)
- Create: `app/src/virki/VirkiSidebar.vue`
- Create: `app/src/virki/logo.svg` (lockup enviado pelo Owner) e `app/public/favicon.svg` (só o "V", viewBox 0 0 64 64)
- Modify: `app/src/layouts/base.layout.vue` (trocar hero `IT - TOOLS` + `CollapsibleToolMenu` pelo `VirkiSidebar`; largura 248 px; gaveta < 900 px usando o `MenuLayout` existente)
- Modify: `app/src/router.ts` (rota `/c/:category/:sub?` → `CategoryPage.vue`, Task 5)
- Test: `app/src/virki/VirkiSidebar.test.ts`

**Interfaces:**
- Consumes: `CATEGORIES`, `groupByTaxonomy` (Task 1); `useToolStore().tools`.
- Produces: links `/c/<categoryId>` e `/c/<categoryId>/<subcategoria-slug>`; `slugify(sub: string): string` exportado de `taxonomy.ts` (minúsculas, sem acento, espaços → `-`).

- [ ] **Step 1: Write the failing test**: com 3 ferramentas mock, renderiza "Tudo 3", "PDF 2", "Dev e dados 1"; categoria sem ferramentas não aparece; na rota `/c/pdf` aparecem as subcategorias de PDF com contagem; rodapé contém "Tudo roda no seu navegador"; existe `img`/`svg` com `aria-label="Virki OS"`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(ui): barra lateral com categorias e subcategorias`.

### Task 5: Home Console e página de categoria

**Files:**
- Create: `app/src/virki/ToolRow.vue` (ícone da categoria, nome, "Categoria · Subcategoria · descrição")
- Create: `app/src/virki/HomeConsole.vue`
- Create: `app/src/virki/CategoryPage.vue` (lista `ToolRow` da categoria/subcategoria)
- Modify: `app/src/pages/Home.page.vue` (renderizar `HomeConsole`)
- Test: `app/src/virki/HomeConsole.test.ts`

**Interfaces:**
- Consumes: `useRecentTools().recentTools` (Task 3), `classify`, `CategoryIcon`, store da command palette (`src/modules/command-palette/command-palette.store.ts`) para busca.

Comportamento: título "O que você quer fazer hoje?"; campo de comando que filtra ao digitar usando a mesma busca da command palette e mostra até 6 `ToolRow`, Enter abre a primeira; Ctrl K foca o campo; seção "Recentes" agrupa `recentTools` por categoria (no máximo 3 grupos, 4 itens cada) com fundo da cor da categoria a 7%; sem recentes, mostra "Comece pela busca acima"; linha de atalhos (Ctrl K buscar, / filtrar categoria).

- [ ] **Step 1: Write the failing test**: digitar "json" lista uma ferramenta JSON mock; Enter chama `router.push` com o path dela; com 2 recentes (PDF e JSON) aparecem os grupos "PDF" e "Dev e dados"; sem recentes aparece "Comece pela busca acima".
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(ui): home console com busca e recentes agrupados`.

### Task 6: Cabeçalho único de ferramenta

**Files:**
- Modify: `app/src/layouts/tool.layout.vue` (cabeçalho: `CategoryIcon` 34 px sólido, nome, "Categoria · Subcategoria", `FavoriteButton` existente; corpo da ferramenta inalterado)
- Test: `app/src/layouts/tool.layout.test.ts`

- [ ] **Step 1: Write the failing test**: montando o layout com `meta` de `/json-prettify` (category JSON), o cabeçalho mostra "Dev e dados · JSON" e o botão de favoritar.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(ui): cabeçalho de ferramenta com categoria e subcategoria`.

### Task 7: Verificação integrada

- [ ] **Step 1:** Suíte completa no Docker: `vitest run` (esperado: todos passam; antes eram 1343) e `pnpm typecheck` e `pnpm lint` sem erros novos.
- [ ] **Step 2:** `docker compose up --build` e abrir `http://127.0.0.1:8473` (ou 8080 se a PR 15 não estiver no main): home, `/c/pdf`, `/c/pdf/organizar`, uma ferramenta nativa e uma do BentoPDF; conferir recentes após voltar.
- [ ] **Step 3:** Largura 375 px: barra lateral escondida, abre pela gaveta.
- [ ] **Step 4:** Registrar no corpo da PR o que não foi verificado (por exemplo, e2e do upstream que esperam "IT Tools").
- [ ] **Step 5: Commit** de ajustes, push e PR.
