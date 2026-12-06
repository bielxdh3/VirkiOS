# Telas próprias, etapa 1 (base): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Layout novo de página de ferramenta para o portal inteiro, preferências, movimento, componentes comuns e os 7 modelos de tela, prontos para as levas OmniTools e PDF.

**Architecture:** Um módulo `app/src/virki/kit/` com o sistema visual (fonte, movimento, preferências, avisos, caixa "O que aconteceu", partículas) e `app/src/virki/templates/` com os 7 modelos. Cada ferramenta nova é uma configuração `defineVkTool()` (textos via i18n, opções declarativas, função de lógica) renderizada por um modelo. O `tool.layout.vue` atual ganha topo com Voltar, barra lateral recolhida em trilho de ícones e rodapé com botões de código.

**Tech Stack:** Vue 3, Vite, Naive UI (tema do Virki), Pinia, vue-i18n (`pt.yml`/`en.yml`), ícones Tabler (`~icons/tabler/*`), `@fontsource/*`, fflate, vitest. pnpm só no Docker (`vk-dev`), com `-e HOSTNAME=`.

**Spec:** `docs/design/telas-proprias.md` (esboço de referência: `docs/design/telas-proprias/esboco-comprimir-pdf.html`)

## Global Constraints

- Visual igual ao esboço aprovado: cores `--vk-*`, fonte padrão **Sora**, raio 10 px nos campos, alturas 42–48 px, painel com largura máxima 960 px.
- Nenhum controle com cara de HTML cru: seleção, caixa de marcar, faixa e grupo de botões usam Naive UI com o tema do Virki.
- Animação nunca decide estado: lista, avisos e remoções mudam por clique ou `setTimeout`/`setInterval`; animação é só enfeite e precisa terminar no estado certo mesmo com `requestAnimationFrame` e `Element.animate` parados.
- Curva de movimento única: `--vk-ease: cubic-bezier(.22,1.15,.36,1)`; entrada "Suave" = sobe 10 px + aparece, 550 ms, atraso 45 ms por bloco.
- Todo texto novo em `app/locales/pt.yml` **e** `app/locales/en.yml` (pt é referência); nada escrito direto no código.
- Rodapé: botões "Código original" (ícone GitHub) e "Código do Virki", canto inferior direito da página, sem linha divisória, não fixos.
- Download: 1 arquivo → "Baixar <tipo>"; 2+ → "Baixar todos" + baixar por linha + "Baixar em .zip"; acima de 5 arquivos o .zip vira o botão principal.
- Desfazer: aviso por exclusão, canto inferior esquerdo, anel + número contando 5 s de tempo real, pausa com mouse em cima, empilha (mais recente em cima), devolve à posição original, Ctrl+Z desfaz o último.
- Tema claro existente continua funcionando (tokens com valores claros).
- Revisão obrigatória: cada tarefa passa por revisor e rodadas de correção até voltar limpa; a verificação final inclui teste no navegador do app.

## Review Focus

- Excluir 2 linhas rápido e desfazer em ordem trocada: ordem original volta; contador chega a 0 e o aviso sai mesmo com a aba sem pintar quadros.
- Mudar opção depois de processar: resultados marcados como desatualizados, "Opções mudaram · <ação> de novo"; nunca resultado antigo apresentado como novo.
- Tela de 375 px: nada cortado (tamanho e ✕ visíveis), barra lateral vira barra inferior, alvos de toque ≥ 44 px.
- Teclado: grupos de botões com setas, seleções abrem/fecham com Enter/Esc, "Avançado" com `aria-expanded`, painel de preferências prende o foco e devolve ao fechar.
- Preferências salvas e aplicadas antes da primeira pintura (sem piscar a fonte padrão).

---

### Task 1: Fonte, movimento e tokens

**Files:**
- Modify: `app/src/virki/tokens.css`, `app/src/themes.ts`, `app/src/main.ts`, `app/package.json`
- Create: `app/src/virki/kit/fonts.ts`, `app/src/virki/kit/fonts.test.ts`, `app/public/fonts/fontshare/` (Satoshi e General Sans woff2 + `LICENSE.txt` da Fontshare ITF FFL)

**Interfaces:**
- Produces: `FONTS: readonly FontOption[]` (`{ id, label, family, note?: 'padrao' | 'leitura-facil' }`, 25 itens na ordem do spec, `id: 'sora'` primeiro); `loadFont(id): Promise<void>` (importa só o CSS daquela fonte: `@fontsource/<pacote>` ou `/fonts/fontshare/*.css`; `'arial'` e `'sistema'` não carregam nada); `fontFamily(id): string`.
- Tokens novos em `:root`: `--vk-font` (padrão Sora), `--vk-fs` (14px), `--vk-ease`, `--vk-ok: #5FD38D`, `--vk-warn: #F0A35E`, `--vk-surface-2: #30343F` (borda forte), `--vk-radius: 10px`.

- [ ] **Step 1:** Testes: `FONTS` tem 25 itens, ids únicos, primeiro é `sora`; `fontFamily('sistema') === 'system-ui'`; `loadFont('arial')` resolve sem importar nada; `loadFont('xyz')` rejeita.
- [ ] **Step 2:** Rodar, ver falhar.
- [ ] **Step 3:** Adicionar `@fontsource/sora` e os pacotes das outras fontes do Google Fonts (`geist-sans`, `manrope`, `outfit`, `plus-jakarta-sans`, `dm-sans`, `poppins`, `nunito`, `lexend`, `space-grotesk`, `ibm-plex-sans`, `work-sans`, `rubik`, `montserrat`, `raleway`, `figtree`, `onest`, `atkinson-hyperlegible`, `comic-neue`, `lora`; Inter já existe). Sora 400/500/600/700 importada em `main.ts`; as outras só via `loadFont`. Trocar Inter por Sora em `themes.ts` (`fontFamily: 'var(--vk-font), system-ui, sans-serif'`).
- [ ] **Step 4:** Passar; `pnpm build` no container sem erro. **Step 5: Commit** `feat(telas): fonte Sora, 25 fontes sob demanda e tokens de movimento`.

### Task 2: Preferências

**Files:**
- Create: `app/src/virki/kit/prefs.store.ts`, `app/src/virki/kit/prefs.store.test.ts`, `app/src/virki/kit/PrefsDrawer.vue`, `app/src/virki/kit/PrefsDrawer.test.ts`
- Modify: `app/index.html` (script antes da pintura), `app/src/main.ts`, `app/locales/pt.yml`, `app/locales/en.yml`

**Interfaces:**
- Consumes: `FONTS`, `loadFont`, `fontFamily` (Task 1).
- Produces: `usePrefsStore()` com `font: string` (padrão `'sora'`), `textSize: 'pequeno' | 'normal' | 'grande'` (13/14/15.5 px), `motion: 'completas' | 'reduzidas' | 'desligadas'`, `advanced: 'rolar' | 'ficar'`, `reset()`. Salvo em `localStorage['vkPrefs']` (JSON). Aplica em `<html>`: `--vk-font`, `--vk-fs`, classe `vk-motion-reduzidas`/`vk-motion-desligadas`. `prefers-reduced-motion: reduce` sem preferência salva → `reduzidas`.
- Script em `index.html` lê `vkPrefs` e aplica fonte/tamanho/movimento antes do Vue montar.
- `PrefsDrawer.vue`: `v-model:show`, painel pela direita (`n-drawer`, 380 px), campos do spec, "Restaurar padrão"; cada fonte da lista escrita na própria letra (carregar as 25 ao abrir a lista).

- [ ] **Step 1:** Testes do store: padrões; salvar/ler `vkPrefs`; JSON inválido → padrões; `reset()`; aplica variáveis e classes em `document.documentElement`; `prefers-reduced-motion` mapeia para `reduzidas`.
- [ ] **Step 2:** Teste do drawer: Esc fecha e devolve foco ao botão que abriu; trocar "Tamanho do texto" atualiza `--vk-fs`.
- [ ] **Step 3:** Implementar. **Step 4:** Passar. **Step 5: Commit** `feat(telas): preferências de fonte, tamanho, animações e Avançado`.

### Task 3: Layout da página de ferramenta

**Files:**
- Modify: `app/src/layouts/tool.layout.vue`, `app/src/layouts/base.layout.vue`, `app/src/components/MenuLayout.vue`, `app/src/virki/VirkiSidebar.vue`, `app/src/stores/style.store.ts`, `app/src/tools/tools.types.ts`, `app/src/tools/tool.ts`
- Create: `app/src/virki/kit/CodeLinks.vue`, `app/src/virki/kit/source-links.ts`, `app/src/virki/kit/source-links.test.ts`, `app/src/layouts/tool.layout.test.ts`

**Interfaces:**
- `Tool` ganha `source?: { original?: string; virki?: string }`. Sem `source`, `sourceLinks(tool)` devolve: original = `https://github.com/sharevb/it-tools/tree/main/src/tools/<slug>` (ferramentas herdadas), virki = `https://github.com/bielxdh3/VirkiOS/tree/main/app/src/tools/<slug>`. Ferramentas `vk` (criadas no Virki, `source.original === null`) mostram só o botão do Virki.
- Página de ferramenta: topo (60 px) com "← Voltar" (`router.back()`; sem histórico → página da categoria) e caminho "Categoria / Ferramenta"; cabeçalho (ícone da categoria, título, descrição); conteúdo; `DownloadButton` existente; `CodeLinks` no canto inferior direito, fora da coluna centralizada, empurrado para o fim com `margin-top: auto`.
- Barra lateral nas rotas de ferramenta: trilho de ícones de 60 px; ☰ abre por cima (overlay, 248 px), fecha ao clicar fora ou Esc; estado salvo (`isMenuCollapsed`). Home e categoria: aberta como hoje. ≤ 640 px: barra inferior com Início, Buscar, categoria atual, Preferências. ⚙ Preferências no pé do trilho abre o `PrefsDrawer`.

- [ ] **Step 1:** Testes: `sourceLinks` para ferramenta herdada, ferramenta com `source` explícito e ferramenta `vk`; layout renderiza Voltar, caminho e os dois botões; trilho não empurra o conteúdo quando aberto (classe de overlay); Esc fecha.
- [ ] **Step 2:** Rodar, ver falhar. **Step 3:** Implementar. **Step 4:** Passar; conferir 3 ferramentas antigas no navegador do app (texto, arquivo, Monaco) sem quebra. **Step 5: Commit** `feat(telas): página de ferramenta com Voltar, trilho lateral e botões de código`.

### Task 4: Tema do Naive UI e controles

**Files:**
- Modify: `app/src/themes.ts`
- Create: `app/src/virki/kit/VkSegmented.vue`, `app/src/virki/kit/VkSegmented.test.ts`

**Interfaces:**
- Overrides do tema escuro e claro para `Select`/`InternalSelectMenu` (fundo `--vk-surface-active`, borda `--vk-surface-2`, raio 10, opção marcada em `--vk-brand`, item com texto secundário à direita via `render-label`), `Checkbox` (18 px, raio 5), `Slider` (trilho 6 px, alça branca com borda da marca), `Input`/`InputNumber` (altura 42), `Button` (altura 44, raio 10), `Drawer`, `Tooltip`. Menus abrem e fecham com a curva `--vk-ease` (transição do Naive configurada).
- `VkSegmented`: `modelValue`, `options: { value, label }[]`; pílula que desliza; `role="radiogroup"`, setas mudam a opção; reposiciona a pílula em resize e quando a fonte/tamanho muda.

- [ ] **Step 1:** Testes do `VkSegmented`: clique e setas emitem `update:modelValue`; `aria-checked` certo; pílula acompanha a opção depois de trocar `--vk-fs`.
- [ ] **Step 2–4:** Falhar, implementar, passar. **Step 5: Commit** `feat(telas): tema dos controles e grupo de botões`.

### Task 5: Avisos, desfazer e partículas

**Files:**
- Create: `app/src/virki/kit/toasts.ts`, `app/src/virki/kit/toasts.test.ts`, `app/src/virki/kit/VkToasts.vue`, `app/src/virki/kit/dust.ts`, `app/src/virki/kit/dust.test.ts`

**Interfaces:**
- `useToasts()`: `undoToast({ label, onUndo, durationMs = 5000 }): string` (id), `notice({ text, tone: 'info' | 'warn' }): string`, `dismiss(id)`, `undoLast()` (ligado a Ctrl/Cmd+Z fora de campos de texto), `toasts: Ref<ToastItem[]>` (mais recente primeiro). Contagem por `setInterval(50)` com tempo real; pausa enquanto `hovered`/`focused`; remoção por `setTimeout`, nunca por evento de animação.
- `VkToasts.vue`: canto inferior esquerdo (acima da barra inferior no celular), anel SVG + número, `aria-live="polite"`.
- `dust(el: HTMLElement, opts?: { motion })`: desenha a linha num canvas fora da tela e solta partículas de 2 px da esquerda para a direita, cerca de 1,6 s; canvas removido por `setTimeout(3000)` mesmo sem quadros; não faz nada com `motion !== 'completas'`.

- [ ] **Step 1:** Testes (fake timers): dois `undoToast` → ordem mais recente primeiro; após 5 s ambos saem; hover pausa; `undoLast` chama o `onUndo` do mais recente; com `requestAnimationFrame` stubado para nunca chamar, os avisos ainda saem; `dust` com movimento reduzido não cria canvas; canvas some após 3 s com rAF parado.
- [ ] **Step 2–4.** **Step 5: Commit** `feat(telas): avisos com desfazer e efeito de partículas`.

### Task 6: Definição de ferramenta e motor de tarefas

**Files:**
- Create: `app/src/virki/kit/define-vk-tool.ts`, `app/src/virki/kit/define-vk-tool.test.ts`, `app/src/virki/kit/job-runner.ts`, `app/src/virki/kit/job-runner.test.ts`, `app/src/virki/kit/file-check.ts`, `app/src/virki/kit/file-check.test.ts`, `app/src/virki/kit/engines.ts`, `app/src/virki/kit/engines.test.ts`

**Interfaces:**
- `defineVkTool(config: VkToolConfig): Tool` registra como ferramenta normal (rota, busca, categoria, download). `VkToolConfig`: `id` (slug), `template: 'texto' | 'arquivos' | 'juntar' | 'paginas' | 'visual' | 'dados' | 'visualizador'`, `category`, `icon`, `source: { original: string | null; license: 'MIT' | 'AGPL-3.0' | 'GPL-3.0'; virki?: string }`, `accept?: { mime: string[]; ext: string[]; magic?: Uint8Array[] }`, `limits?: { maxBytes?: number; maxFiles?: number }`, `options: VkOption[]`, `advanced?: { group: string; icon: Component; options: VkOption[] }[]`, `engine?: EngineId`, `run(input, opts, ctx): Promise<VkResult>`, `estimate?(input, opts): number`, `capabilities?: ('SharedArrayBuffer' | 'OffscreenCanvas' | 'WebAssembly')[]`. Textos vêm de `tools.<id>.*` (título, descrição, `options.<key>.label`, `options.<key>.hint` ou `options.<key>.hints.<value>`, `errors.<code>.what|todo`).
- `VkOption` (união por `kind`): `text`, `textarea`, `number` (com `unit`), `select`, `segmented`, `toggle`, `checkbox`, `range`, `color`, `pageRange`, `secondFile`, `timeRange`, `datetime`, `rows`, `password`; campos comuns `key`, `default`, `warnWhen?(value)` (dica em laranja).
- `VkResult`: por item `{ id, status: 'ok' | 'same' | 'error' | 'locked', blob?, name?, text?, bytesBefore?, bytesAfter?, error?: { code, details } }`.
- `createJobRunner({ concurrency = 2 })`: fila por item, progresso por item, `cancel()` encerra os Workers do motor e mantém os itens prontos; marca `stale` quando a assinatura das opções muda depois de pronto; `runFrom(items)` processa só pendentes.
- `checkFile(file, accept): Promise<'ok' | 'tipo' | 'grande'>` lendo os primeiros bytes (magic) além da extensão.
- `loadEngine(id, onProgress)`: registro de motores (`pymupdf`, `ghostscript`, `cpdf`, `qpdf`, `libreoffice`, `tesseract`, `ffmpeg`) com `{ url, bytes }`; primeira carga mostra tamanho e progresso e pode ser cancelada; depois vem do cache. Nesta etapa os motores ficam só registrados com URLs locais `/wasm/<id>/`; os arquivos entram nas levas.
- `missingCapabilities(list): string[]`.

- [ ] **Step 1:** Testes: `defineVkTool` gera `Tool` com rota `/<id>` e chaves i18n; opção sem texto em `pt` ou `en` faz o teste de i18n falhar (varre `tools.<id>.*` nos dois arquivos); runner: concorrência, cancelar mantém prontos, `stale` após mudar opção, erro de um item não para os outros ("197 de 200"); `checkFile` recusa um `.pdf` cujo conteúdo é PNG; `missingCapabilities(['SharedArrayBuffer'])` com o global ausente.
- [ ] **Step 2–4.** **Step 5: Commit** `feat(telas): definição de ferramenta, fila de tarefas e checagem de arquivo`.

### Task 7: Peças comuns dos modelos

**Files:**
- Create em `app/src/virki/templates/parts/`: `ToolPanel.vue`, `OptionField.vue`, `OptionsForm.vue`, `AdvancedPanel.vue`, `WhyBox.vue`, `ActionRow.vue`, `DropZone.vue`, `FileList.vue`, `FileRow.vue`, `PrivacyBadge.vue`, `EngineLoader.vue`, e testes `*.test.ts` para `OptionsForm`, `AdvancedPanel`, `ActionRow`, `FileList`

**Interfaces:**
- Consumes: Tasks 4–6.
- `OptionField` renderiza cada `VkOption` com o controle do tema; mostra a dica da opção (troca só o texto, com transição curta; laranja quando `warnWhen`).
- `AdvancedPanel`: fechado, contagem real de ajustes, cartões de altura igual (grid `auto-fit, minmax(240px,1fr)`), abre/fecha animando altura (`grid-template-rows 0fr→1fr`), rola até as opções se `prefs.advanced === 'rolar'`, `inert` quando fechado.
- `WhyBox`: "O que aconteceu" / "O que fazer" + ações opcionais (ex.: abrir outra ferramenta, "Copiar detalhes técnicos" com fallback de mostrar o texto num aviso).
- `ActionRow`: regras de download do spec; estimativa; "Cancelar" durante a tarefa; "Opções mudaram · <ação> de novo"; "<ação> os novos" quando há prontos e pendentes; contagens de senha e erro.
- `DropZone`: botão com `<input type=file multiple>` escondido; arrastar acende; soltar fora da zona não navega; recusa tipo errado com `notice`.
- `FileList`/`FileRow`: linha com nome (reticências + `title`), tamanho antes → depois e %, ações (baixar, ✕), barra de progresso; senha na própria linha (com "senha incorreta"); `WhyBox` para `same`, `error`, `locked`; excluir = remove do estado na hora + `dust` + `undoToast` que devolve à posição original (por `seq`); não deixa excluir item em processamento.
- `EngineLoader`: na primeira vez de um motor, "Esta ferramenta precisa baixar <nome> (<tamanho>) uma vez" com progresso e Cancelar.
- `PrivacyBadge`: "Processado no seu aparelho".

- [ ] **Step 1:** Testes: `ActionRow` (1 pronto → "Baixar <tipo>"; 3 → "Baixar todos" + ".zip"; 6 → ".zip" principal; `stale`; contagem de erro e senha); `FileList` (excluir 2, desfazer em ordem trocada devolve ordem original; item em processamento sem ✕); `AdvancedPanel` (`aria-expanded`, contagem, `inert`); `OptionsForm` (dica muda com o valor, laranja com `warnWhen`).
- [ ] **Step 2–4.** **Step 5: Commit** `feat(telas): peças comuns dos modelos`.

### Task 8: Modelos 1 (Texto) e 2 (Arquivos → resultado)

**Files:**
- Create: `app/src/virki/templates/TemplateTexto.vue`, `app/src/virki/templates/TemplateArquivos.vue`, testes, `app/src/virki/templates/index.ts` (`templateFor(id)`)

**Interfaces:**
- Texto: entrada (esconde quando a ferramenta não tem entrada), opções, saída com copiar/baixar; roda ao digitar com debounce 250 ms se `config.live`, senão botão.
- Arquivos: `DropZone` + `FileList` + `OptionsForm` + `AdvancedPanel` + `ActionRow`; segundo arquivo nomeado quando há opção `secondFile`; tela vazia com zona maior e botão desativado "Adicione um <tipo> para começar" (a zona só cresce depois que a última linha excluída terminou de sair, para não cobrir as partículas); `beforeunload` enquanto há tarefa ou resultado não baixado; prévia do resultado (primeira página/imagem/áudio) quando `config.preview`.

- [ ] Testes com ferramentas falsas (lógica de mentira em teste): fluxo vazio → 1 arquivo → processar → baixar; 2 arquivos com um `locked` e um `error`; mudar opção depois → desatualizado; cancelar no meio. Implementar, passar, commit `feat(telas): modelos Texto e Arquivos`.

### Task 9: Modelos 3 (Juntar), 4 (Páginas) e 5 (Visual)

**Files:**
- Create: `TemplateJuntar.vue`, `TemplatePaginas.vue`, `TemplateVisual.vue`, `parts/SortableList.vue`, `parts/PageGrid.vue`, `parts/page-range.ts` (+ teste), testes

**Interfaces:**
- Juntar: lista ordenável por arrasto **e** por botões ↑/↓ (teclado), sai um arquivo.
- Páginas: miniaturas via `pdfjs-dist` (já no projeto) sob demanda (IntersectionObserver), selecionar/arrastar/girar/apagar; `parsePageRange('1-3,5', total)` ↔ seleção sincronizada.
- Visual: prévia grande com sobreposição (retângulo arrastável com alças e teclado), ajustes ao lado, antes/depois.

- [ ] Testes: `parsePageRange` (intervalos, inválidos, fora do total); reordenar por teclado; seleção ↔ campo de intervalo. Implementar, passar, commit `feat(telas): modelos Juntar, Páginas e Visual`.

### Task 10: Modelos 6 (Ver e editar dados) e 7 (Visualizador)

**Files:**
- Create: `TemplateDados.vue`, `TemplateVisualizador.vue`, `parts/DataTable.vue`, testes

**Interfaces:**
- Dados: arquivo entra → tabela/árvore editável (`n-data-table` com o tema) → "Salvar alterações".
- Visualizador: casca do Virki (barra de ferramentas lateral, cores nossas) em volta de um visualizador de biblioteca (`pdfjs-dist` nesta etapa); a ferramenta fornece os modos da barra. Nenhuma página de projeto externo é carregada.

- [ ] Testes: editar célula marca "alterações não salvas"; barra do visualizador chama o modo da ferramenta. Implementar, passar, commit `feat(telas): modelos Dados e Visualizador`.

### Task 11: Galeria de modelos e entrada suave

**Files:**
- Create: `app/src/virki/templates/gallery/` (uma ferramenta de demonstração por modelo, lógica falsa, textos pt/en), rota só em desenvolvimento `/vk-modelos`
- Create: `app/src/virki/kit/entrance.ts` (+ teste)
- Modify: `app/src/ui/demo/demo.routes.ts`

**Interfaces:**
- `useEntrance(root)`: aplica a entrada "Suave" aos blocos `.vk-a` (atraso por índice), aceno no ícone; classe final aplicada por `setTimeout(2000)` para nada ficar invisível sem quadros; nada em `reduzidas`/`desligadas`.

- [ ] Teste: com rAF parado, após 2 s todos os `.vk-a` visíveis. Implementar galeria e entrada, commit `feat(telas): galeria dos modelos e entrada suave`.

### Task 12: Verificação e revisão

- [ ] Suíte completa, typecheck, oxlint no container (sem novos erros em relação à linha de base: 0 erros de tipo; 53 avisos e 1 erro pré-existente no oxlint).
- [ ] `docker compose up -d --build` (porta 8473) e, no navegador do app: `/vk-modelos` (os 7 modelos, incluindo excluir 2 + desfazer, senha, erro, opções mudaram, Avançado rolando), 375 px, teclado, preferências salvas após recarregar, 5 ferramentas antigas sem quebra.
- [ ] Rodadas de revisão (revisor + correções) até uma rodada voltar limpa; registrar na PR o que foi verificado e o que não.
- [ ] PR para `main` com problema/solução, critérios de aceite, testes e resultados, estado do CI, capturas ligadas ao HEAD atual (desktop e 375 px); comentar `@OrcAuditor` no PR; corrigir os achados confirmados (com teste de regressão), responder no PR com evidências e pedir nova revisão até voltar CLEAN; aguardar aprovação do Owner para merge.
