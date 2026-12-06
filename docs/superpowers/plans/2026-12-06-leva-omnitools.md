# Leva 2 — OmniTools nativas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As 67 ferramentas do OmniTools deixam de abrir a tela original em `/omni/`. 64 viram ferramentas nativas do Virki montadas nos modelos de tela, 2 viram redirecionamento para o `csv-to-data`, e o editor de imagem fica no `/omni/` até a Leva 4.

**Architecture:**
- Cada ferramenta é uma pasta `app/src/tools/<id>/`:
  - `index.ts` exporta `tool = defineVkTool({...})`;
  - `service.ts` traz a lógica copiada do OmniTools no commit fixo, com o aviso MIT no topo;
  - `service.test.ts` traz os testes do OmniTools adaptados.
- Um mapa único `OMNI_MIGRATED` (caminho antigo → caminho novo) tira cada entrada migrada do menu do sub-app e redireciona:
  - na navegação dentro do app, pelo router;
  - em quem chega direto pelo endereço antigo, pelo nginx;
  - nos favoritos e recentes guardados.
- As ferramentas de áudio e vídeo usam um executor ffmpeg compartilhado (`kit/ffmpeg.ts`), copiado do `lib/ffmpeg.ts` do OmniTools mas com o núcleo empacotado pelo próprio Virki, nunca por CDN.

**Tech Stack:**
- Vue 3, Vite, Naive UI, vue-i18n, vitest.
- `@ffmpeg/ffmpeg` 0.12 + `@ffmpeg/core` 0.12.10, que já estão no Virki.
- Novas: `pdf-lib`, `to-words` e `browser-image-compression`.

**Spec:** `docs/design/telas-proprias.md` (seções "Ordem de entrega" item 2, "Não quebrar quando o original atualizar", "Idiomas", "Decisões minhas"). Classificação por ferramenta: `docs/design/telas-proprias/classificacao.md` (tabela OmniTools).

## Global Constraints

- **Origem da lógica.** Copiada do OmniTools no commit `9244e02923d99cde143ddd5b8d761d9ed0997da4` (o `OMNI_SHA` de `apps/omnitools/Dockerfile`).
  - **Cópia local de referência:** `E:\Claude\tmp\omni-tools`, só leitura e apagada ao fim da leva. Se não existir, recrie com `git init`, `git fetch --depth 1` do SHA e `git checkout FETCH_HEAD`.
  - **Topo de todo arquivo copiado:** um comentário com o aviso MIT do OmniTools (`Copyright (c) 2024 Ibrahima Gaye Coulibaly`, licença MIT) e o caminho de origem.
- **Telas.** "As opções e os resultados são os dos originais; só a tela muda."
  - Os valores padrão das opções são os de `initialValues` do `index.tsx` original.
  - Nenhum componente, fonte ou tela do OmniTools aparece para o usuário.
- **Textos.** Todo texto vai em `app/locales/pt.yml` e `app/locales/en.yml`, chaves `tools.<id>.*` (as que `requiredI18nKeys` exige).
  - O ponto de partida são as traduções do próprio OmniTools (`public/locales/pt/*.json` e `en/*.json`), reescritas no tom simples do esboço.
  - Erros sempre em "O que aconteceu / O que fazer".
- **Créditos.** `source: { original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/<pasta de origem>', license: 'MIT' }`. O "Código do Virki" sai sozinho pela pasta da ferramenta.
- **Motores.** Tudo no navegador. O ffmpeg vem de `@ffmpeg/core?url` e `@ffmpeg/core/wasm?url`, como `src/tools/gif-to-mp4/gif-to-mp4.vue` já faz. Nada de unpkg nem CDN.
- **Dependências novas.** Só estas três, nas versões do OmniTools:
  - `pdf-lib` `^1.17.1`
  - `to-words` `^5.6.1`
  - `browser-image-compression` `^2.0.2`
- **Ambiente.** pnpm e node só no container `vk-dev`: `MSYS_NO_PATHCONV=1 docker exec -w /app -e HOSTNAME= vk-dev pnpm <cmd>`. Se o vitest estourar o tempo do worker no start frio, rode `node node_modules/vitest/vitest.mjs run <arquivos>` direto, sem mexer na config.
- **Gates por tarefa.**
  - `vitest run` nos testes tocados, `pnpm typecheck` limpo e `pnpm lint` no baseline (1 erro herdado).
  - Commits em português no estilo `feat(omni): ...`, um por marco real, com exatamente um trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Push a cada commit.
- **O que não muda.** O container `omnitools` continua (só sai no fim da Leva 4) e o editor de imagem (`/omni/image-generic/editor`) continua no menu.

## Review Focus

1. **Endereço antigo `/omni/...` salvo** em favorito, recente ou link externo → leva à ferramenta nova, sem tela vazia (Task 1).
2. **Arquivo de mídia que o ffmpeg não lê** (extensão de vídeo com conteúdo quebrado) → caixa "O que aconteceu / O que fazer", nunca o log cru do ffmpeg (Task 2).
3. **Cancelar no meio de um vídeo longo** → o trabalho para de verdade e a próxima execução funciona sem recarregar a página (Task 2).
4. **Texto vazio ou só espaços** numa ferramenta de texto → resultado vazio e sem erro (Tasks 4 a 7, um teste por lote).
5. **Imagem com transparência** em girar ou comprimir → a transparência é mantida (Task 10).

---

## Tabela de ferramentas (fonte única dos ids)

Os números são os de `classificacao.md`. "Modelo" é o `template` do `defineVkTool`. "Categoria" é o `category` (ver Task 1 para `Audio` e `Video`). A coluna "Origem" é a pasta em `src/pages/tools/` do OmniTools.

| # | id | Modelo | Categoria | Origem | Task |
|---|---|---|---|---|---|
| 43 | censor-words | texto | Text | string/censor | 4 |
| 44 | create-palindrome | texto | Text | string/create-palindrome | 4 |
| 45 | email-extractor | texto | Text | string/email-extractor | 4 |
| 46 | extract-substring | texto | Text | string/extract-substring | 4 |
| 47 | hidden-character-detector | texto | Text | string/hidden-character-detector | 4 |
| 48 | join-text | texto | Text | string/join | 4 |
| 49 | palindrome-checker | texto (`live`) | Text | string/palindrome | 4 |
| 50 | randomize-case | texto | Text | string/randomize-case | 4 |
| 51 | repeat-text | texto | Text | string/repeat | 4 |
| 52 | reverse-text | texto | Text | string/reverse | 1 (piloto) |
| 53 | rot13 | texto | Text | string/rot13 | 4 |
| 54 | rotate-text | texto | Text | string/rotate | 4 |
| 55 | split-text | texto | Text | string/split | 4 |
| 56 | table-text-converter | texto | Text | string/table-text-converter | 4 |
| 57 | truncate-text | texto | Text | string/truncate | 4 |
| 35 | list-duplicates | texto | Text | list/duplicate | 5 |
| 36 | list-most-popular | texto | Text | list/find-most-popular | 5 |
| 37 | list-chunk | texto | Text | list/group | 5 |
| 38 | list-rotate | texto | Text | list/rotate | 5 |
| 39 | list-shuffle | texto | Text | list/shuffle | 5 |
| 40 | list-truncate | texto | Text | list/truncate | 5 |
| 41 | list-unwrap | texto | Text | list/unwrap | 5 |
| 42 | list-wrap | texto | Text | list/wrap | 5 |
| 1 | change-csv-separator | texto | Data | csv/change-csv-separator | 6 |
| 2 | csv-rows-to-columns | texto | Data | csv/csv-rows-to-columns | 6 |
| 3 | csv-to-tsv | texto | Data | csv/csv-to-tsv | 6 |
| 6 | find-incomplete-csv-records | texto | Data | csv/find-incomplete-csv-records | 6 |
| 7 | insert-csv-columns | texto | Data | csv/insert-csv-columns | 6 |
| 8 | swap-csv-columns | texto | Data | csv/swap-csv-columns | 6 |
| 9 | transpose-csv | texto | Data | csv/transpose-csv | 6 |
| 10 | tsv-to-json | texto | Data | csv/tsv-to-json | 6 |
| 4 | → `/csv-to-data` | redirecionamento | — | csv/csv-to-xml | 6 |
| 5 | → `/csv-to-data` | redirecionamento | — | csv/csv-to-yaml | 6 |
| 30 | arithmetic-sequence | texto (`noInput`) | Maths | number/arithmetic-sequence | 7 |
| 31 | number-generator | texto (`noInput`) | Maths | number/generate | 7 |
| 32 | number-to-words | texto | Maths | number/number-to-words | 7 |
| 33 | sum-numbers | texto | Maths | number/sum | 7 |
| 65 | check-leap-years | texto | Datetime | time/check-leap-years | 7 |
| 66 | discord-timestamp | texto | Datetime | time/discord-timestamp | 7 |
| 67 | truncate-clock-time | texto | Datetime | time/truncate-clock-time | 7 |
| 11 | audio-converter | arquivos | Audio | converters/audio-converter | 8 |
| 13 | audio-speed | arquivos | Audio | audio/change-speed | 8 |
| 14 | extract-audio | arquivos | Audio | audio/extract-audio | 8 |
| 15 | audio-loop | arquivos | Audio | audio/loop-audio | 8 |
| 16 | merge-audio | juntar | Audio | audio/merge-audio | 8 |
| 17 | audio-trim | arquivos | Audio | audio/trim | 8 |
| 12 | video-to-gif | arquivos | Video | converters/video-to-gif | 9 |
| 18 | video-add-audio | arquivos (`secondFile`) | Video | video/add-audio | 9 |
| 19 | video-speed | arquivos | Video | video/change-speed | 9 |
| 20 | video-compress | arquivos | Video | video/compress | 9 |
| 22 | video-flip | arquivos | Video | video/flip | 9 |
| 23 | gif-speed | arquivos | Video | video/gif/change-speed | 9 |
| 24 | images-to-gif | juntar | Video | video/gif/images-to-gif | 9 |
| 25 | video-loop | arquivos | Video | video/loop | 9 |
| 26 | merge-video | juntar | Video | video/merge-video | 9 |
| 27 | video-resize | arquivos | Video | video/resize | 9 |
| 28 | video-rotate | arquivos | Video | video/rotate | 9 |
| 29 | video-trim | arquivos | Video | video/trim | 9 |
| 60 | image-compress | arquivos | Images | image/generic/compress | 10 |
| 63 | image-rotate | arquivos | Images | image/generic/rotate | 10 |
| 64 | image-to-pdf-pages | arquivos | Images | image/generic/split | 10 |
| 34 | pdf-to-epub | arquivos | PDF | pdf/pdf-to-epub | 10 |
| 58 | image-change-colors | visual | Images | image/generic/change-colors | 11 |
| 59 | image-opacity | visual | Images | image/generic/change-opacity | 11 |
| 61 | image-transparent | visual | Images | image/generic/create-transparent | 11 |
| 21 | video-crop | visual | Video | video/crop-video | 11 |
| 62 | (fica em `/omni/`) | — | — | image/generic/editor | — |

Ferramentas com parecida parcial no Virki (`number-generator`, `list-duplicates`, `list-shuffle`, `censor-words`, `tsv-to-json`) ficam as duas, como manda o design.

---

### Task 1: Migração do menu, redirecionamentos, categorias e piloto `reverse-text`

**Files:**
- Create:
  - `app/src/virki/omni/migrated.ts`
  - `app/src/virki/omni/migrated.test.ts`
  - `apps/omnitools/redirects.conf`
  - `app/src/tools/reverse-text/{index.ts,service.ts,service.test.ts}`
- Modify:
  - `app/src/tools/index.ts` (filtrar o menu do sub-app)
  - `app/src/router.ts`, ou onde as rotas são montadas (redirect em app)
  - `apps/omnitools/nginx.conf` (incluir `redirects.conf` antes do `^~ /omni/`)
  - `apps/omnitools/Dockerfile`, se o include precisar ser copiado
  - `app/src/virki/recent.store.ts` e `app/src/tools/tools.store.ts` (migrar caminhos guardados)
  - `app/src/virki/taxonomy.ts` (`Audio` e `Video` → `midia`)
  - `app/locales/pt.yml` e `en.yml`

**Interfaces:**
- Produces:
  - `OMNI_MIGRATED: Readonly<Record<string, string>>`: chave é o caminho antigo exato (`/omni/string/reverse`); valor é o caminho novo (`/reverse-text`).
  - `migratePath(path: string): string` devolve o novo, ou o mesmo caminho se ele não estiver no mapa.
  - Cada task seguinte acrescenta suas linhas a `OMNI_MIGRATED` e a `redirects.conf`.
- `taxonomy.ts` ganha `Audio: { category: 'midia', subcategory: 'Áudio' }` e `Video: { category: 'midia', subcategory: 'Vídeo' }`. Confira o id real da categoria de mídia em `CATEGORIES`: é a mesma de "Vídeo e áudio".

- [ ] **Step 1: Testes que falham** (`migrated.test.ts`)
  - `migratePath('/omni/string/reverse') === '/reverse-text'` e `migratePath('/json-prettify') === '/json-prettify'`.
  - Todo valor de `OMNI_MIGRATED` é o `path` de uma ferramenta registrada (importe o registro de ferramentas) ou `/csv-to-data`.
  - O menu de `subAppTools` filtrado não contém nenhuma chave de `OMNI_MIGRATED` e ainda contém `/omni/image-generic/editor`.
  - `redirects.conf` (lido com `fs`) tem exatamente uma linha `location = <antigo> { return 301 <novo>; }` por entrada do mapa, e nenhuma a mais.
  - Um favorito guardado como `/omni/string/reverse` aparece em `favoriteTools` como a ferramenta `/reverse-text`; um recente `/omni/string/reverse` vira `/reverse-text` ao carregar.
  - `classify({ path: '/audio-speed', category: 'Audio' }).category` é a categoria de mídia.
- [ ] **Step 2:** rodar os testes e ver falhar.
- [ ] **Step 3: Implementar o mapa, o filtro do menu e o redirect.**
  - O filtro fica em `tools/index.ts`, antes de `allModules`.
  - O redirect no router é uma rota por chave, com `redirect: novo`, para quem clica num link antigo dentro do app.
  - O nginx inclui `redirects.conf`. Locations exatos (`location =`) vencem o prefixo `^~ /omni/`.
  - Favoritos e recentes passam por `migratePath` ao ler.
- [ ] **Step 4: Piloto `reverse-text`.**
  - `service.ts` = `string/reverse/service.ts` mais `reverseString` de `utils/string.ts`, com o aviso MIT.
  - `service.test.ts` = `reverse.service.test.ts` adaptado.
  - Em `index.ts`, o template `texto` e as opções `multiLine` (toggle, padrão `true`), `emptyItems` (toggle, `false`) e `trim` (toggle, `false`), na ordem do original.
  - `run` devolve `{ id, status: 'ok', text }`.
  - Textos pt/en.
- [ ] **Step 5: Teste geral de textos** (`migrated.test.ts`). Para toda ferramenta de `vkToolConfigs()`, `findMissingI18n(config, pt)` e `findMissingI18n(config, en)` dão `[]`. Esse teste vale para todas as tasks seguintes.
- [ ] **Step 6:** rodar `vitest` nos arquivos tocados, mais typecheck e lint.
- [ ] **Step 7:** dois commits: (a) mapa, menu, redirects, categorias; (b) piloto `reverse-text`. Push.

### Task 2: Executor ffmpeg compartilhado

**Files:**
- Create: `app/src/virki/kit/ffmpeg.ts` e `app/src/virki/kit/ffmpeg.test.ts`
- Modify: `app/locales/pt.yml` e `en.yml` (erros comuns de mídia em `vkParts.media.*`)

**Interfaces:**
- Produces:
  - `runFFmpegTask<T>(task: (c: { ffmpeg: FFmpeg; tempFile: (ext: string) => string }) => Promise<T>, opts?: { signal?: AbortSignal; progress?: (p: number) => void }): Promise<T>`. É a mesma assinatura do `lib/ffmpeg.ts` do OmniTools, mais `opts`, para que os `service.ts` copiados mudem só a linha de import.
  - `fetchFile(file: Blob): Promise<Uint8Array>` substitui `@ffmpeg/util` (sem nova dependência).
  - `class MediaUnreadableError extends Error` e `mediaError(e: unknown): { code: 'media-unreadable' | 'media-failed'; details: string }` traduzem a falha para os códigos que as ferramentas listam em `errors`.

- [ ] **Step 1: Testes que falham**, com `@ffmpeg/ffmpeg` mockado por `vi.mock`.
  - Duas tarefas seguidas carregam o núcleo uma vez só.
  - `signal.abort()` durante a tarefa: a promessa rejeita com `AbortError`, `terminate()` é chamado, e a tarefa seguinte carrega de novo e funciona.
  - O evento `progress` do ffmpeg chega a `opts.progress` limitado a 0..1.
  - Um `exec` que retorna código diferente de 0 com log "Invalid data found when processing input" vira `MediaUnreadableError`. Qualquer outro código vira erro com `code: 'media-failed'`, e os detalhes trazem o fim do log.
  - Os `tempFile` são únicos na mesma tarefa, e os arquivos temporários são apagados (`deleteFile`) ao fim, com ou sem erro.
- [ ] **Step 2:** ver falhar.
- [ ] **Step 3: Implementar.**
  - Carga com `coreURL`, `wasmURL` e `classWorkerURL` locais, como `gif-to-mp4.vue`.
  - Cancelar = `terminate()` e zerar a instância, como o `resetFFmpeg` do original.
  - A mensagem "baixando o motor" vem de `ENGINES.ffmpeg` (já existe).
- [ ] **Step 4:** ver passar, mais typecheck e lint.
- [ ] **Step 5:** commit `feat(omni): executor ffmpeg compartilhado com cancelar e erro explicado`. Push.

### Task 3: Modelo Visual — conta-gotas, vídeo e prévia ao vivo

**Files:**
- Modify:
  - `app/src/virki/kit/define-vk-tool.ts` (tipo `visual` e `VkInput.size`)
  - `app/src/virki/templates/TemplateVisual.vue` e `TemplateVisual.test.ts`
  - `app/src/virki/templates/gallery/*` (demo do conta-gotas)
  - locales

**Interfaces:**
- Produces:
  - `visual?: { crop?: boolean; pick?: string; media?: 'image' | 'video' }`. `pick` é a `key` de uma opção `kind: 'color'`: clicar na imagem "antes" grava ali a cor do pixel clicado, em `#rrggbb`.
  - `VkInput.size?: { w: number; h: number }`: o tamanho natural da imagem ou do vídeo, que o modelo mede e entrega no `run`.
  - O `config.live` existente passa a valer também no Visual: a ferramenta roda de novo 250 ms depois da última mudança de opção.

- [ ] **Step 1: Testes que falham.**
  - **Conta-gotas.** Com `visual.pick: 'cor'`, um clique na imagem "antes" (canvas mockado devolvendo o pixel `[255,0,0,255]`) deixa a opção `cor` = `#ff0000`. A área clicável tem `aria-label` vindo de `vkParts.visual.pickLabel`. Pelo teclado, Enter pega a cor do centro.
  - **Vídeo.** Com `visual.media: 'video'`, o "antes" é um `<video>` (sem autoplay, com controles) com o `CropBox` por cima, e o `run` recebe `size` com `videoWidth` e `videoHeight`.
  - **Ao vivo.** Com `live: true`, mudar uma opção roda o `run` uma vez após 250 ms (timers falsos), sem clique.
  - **Sem ao vivo.** Com `live` ausente, nada roda sozinho (comportamento atual).
- [ ] **Step 2:** ver falhar.
- [ ] **Step 3:** implementar. Na galeria `/vk-modelos`, o demo "Visual" ganha um segundo exemplo com conta-gotas.
- [ ] **Step 4:** ver passar, mais typecheck e lint.
- [ ] **Step 5:** commit `feat(telas): modelo Visual com conta-gotas, vídeo e prévia ao vivo`. Push.

### Tasks 4 a 7: Ferramentas de texto (um lote por task)

Mesma forma para cada ferramenta da tabela com Task 4, 5, 6 ou 7. Os lotes são: 4 = string (14), 5 = list (8), 6 = csv (8 + 2 redirecionamentos), 7 = number e time (7).

**Files, por ferramenta:**
- `app/src/tools/<id>/index.ts`, `service.ts` e `service.test.ts`.
- As linhas dela em `OMNI_MIGRATED`, `redirects.conf` e nas locales.

**Interfaces:**
- Consumes: `defineVkTool` (template `texto`), `OMNI_MIGRATED`, e o teste geral de textos da Task 1.
- Opções: uma `VkOption` por campo de `initialValues` do original, com o mesmo padrão. O mapeamento de tipo:
  - `boolean` → `toggle`;
  - `number` → `number` (com `min` e `max` se o original limita);
  - escolha fechada (radio ou select no original) → `segmented` até 3 valores, `select` acima;
  - texto livre → `text`.
- Ferramenta sem entrada no original (`arithmetic-sequence`, `number-generator`): `noInput: true`.
- `palindrome-checker`: `live: true`.

- [ ] **Step 1: Testes que falham.** Por ferramenta, o `service.test.ts` do OmniTools adaptado (só imports). Se o original não tem teste, escreva um com o exemplo de `exampleCards` do `index.tsx` (entrada → `sampleResult`). Por lote, mais dois:
  - **Texto vazio.** Para cada ferramenta do lote com entrada, `run` com `text: ''` e com `text: '   '` devolve `status: 'ok'` sem lançar exceção.
  - **Menu.** As chaves do lote saíram do menu do sub-app (pelo teste da Task 1).
- [ ] **Step 2:** ver falhar.
- [ ] **Step 3:** copiar os `service.ts` (com o aviso MIT, utilitários de `src/utils/*` copiados para dentro do próprio `service.ts` ou para `app/src/tools/_omni-utils/<arquivo>.ts` quando dois ou mais usam). Depois escrever os `index.ts` e os textos pt/en.
  - **Só Task 6:** os redirecionamentos `csv-to-xml` e `csv-to-yaml` são só linhas no mapa e em `redirects.conf`, sem pasta.
  - **Só Task 7:** `number-to-words` adiciona `to-words@^5.6.1` (`pnpm add` no container).
- [ ] **Step 4:** ver passar, mais typecheck e lint.
- [ ] **Step 5:** um commit por grupo de 3 a 5 ferramentas prontas (marcos reais, nunca um por arquivo). Push.

### Tasks 8 e 9: Áudio (8) e Vídeo/GIF (9)

**Files, por ferramenta:** como nas tasks de texto.

**Interfaces:**
- Consumes:
  - `runFFmpegTask`, `fetchFile` e `mediaError` (Task 2).
  - Os templates `arquivos` e `juntar`.
  - `engine: 'ffmpeg'` no config, que mostra o aviso de download.
  - `errors: ['media-unreadable', 'media-failed']`, com textos.
- `accept`:
  - áudio: `audio/*` e as extensões do original;
  - vídeo: `video/*`;
  - GIF: `image/gif`;
  - `images-to-gif`: `image/png`, `image/jpeg` e `image/webp`.
- `preview`: `'audio'` nas de áudio, `'video'` nas de vídeo, `'image'` nas de GIF.
- `video-add-audio`: a opção `audio` é `kind: 'secondFile'` com `accept` de áudio.
- Tempos (`audio-trim`, `video-trim`, `video-to-gif`): `kind: 'timeRange'` quando o original pede início e fim.
- `run` passa `ctx.signal` e `ctx.progress` para `runFFmpegTask`. A falha volta como `{ status: 'error', error: mediaError(e) }`.

- [ ] **Step 1: Testes que falham.** O `service.test.ts` do original, se houver. Por ferramenta, mais um teste com o executor mockado:
  - os argumentos passados ao `exec` para as opções padrão batem com os do original;
  - o nome e o tipo do arquivo de saída estão certos.

  Por task, um teste geral: uma ferramenta do lote com `exec` falhando por "Invalid data" devolve `status: 'error'` com `code: 'media-unreadable'`, e a tela mostra a caixa "O que aconteceu".
- [ ] **Step 2:** ver falhar.
- [ ] **Step 3:** copiar os services, trocando `import { runFFmpegTask } from 'lib/ffmpeg'` e `fetchFile` pelo kit. Depois os `index.ts` e os textos.
- [ ] **Step 4:** ver passar, mais typecheck e lint.
- [ ] **Step 5: Conferir no navegador** uma ferramenta de cada modelo da task, com um arquivo real pequeno, pela galeria ou pelo portal:
  - roda e baixa o resultado;
  - cancelar no meio para o trabalho;
  - rodar de novo funciona.
- [ ] **Step 6:** commits por marco (3 a 5 ferramentas cada). Push.

### Task 10: Imagem (arquivos) e PDF para EPUB

**Files, por ferramenta:** como antes. Dependências: `browser-image-compression@^2.0.2` (`image-compress`) e `pdf-lib@^1.17.1` (`image-to-pdf-pages`).

**Interfaces:**
- `image-compress`:
  - várias imagens (`limits.maxFiles` sem limite baixo);
  - opções do original (tamanho máximo em MB e qualidade);
  - resultado por arquivo, com o .zip do modelo para muitos arquivos.
- `image-rotate`: canvas em vez de ffmpeg (a classificação aponta que o ffmpeg é desnecessário para girar imagem). Ângulos e opções iguais aos do original.
- `image-to-pdf-pages`: `service.ts` do original com `pdf-lib`.
- `pdf-to-epub`: `service.ts` do original com `pdfjs-dist` e `jszip`, que já estão no Virki. Use o mesmo worker do pdfjs que o Virki já configura.

- [ ] **Step 1: Testes que falham.** Os do original (`compress.service.test.ts`, `split/service.test.ts`, os de epub se houver). Mais:
  - **Transparência.** PNG com pixel transparente → girado 90° em `image-rotate` mantém alfa 0 no pixel correspondente. Use o canvas do jsdom com `canvas` mockado, ou extraia a conta de posição para uma função pura testada.
  - **PNG continua PNG.** `image-compress` com PNG de entrada devolve PNG, sem trocar para JPEG.
- [ ] **Step 2:** ver falhar.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** ver passar, mais typecheck e lint. Conferir no navegador uma imagem com transparência girando e comprimindo.
- [ ] **Step 5:** commits por marco. Push.

### Task 11: Ferramentas do modelo Visual

**Interfaces:**
- Consumes: Task 3 (`visual.pick`, `visual.media`, `live`, `VkInput.size`).
- `image-change-colors`:
  - `visual: { pick: 'fromColor' }`, `live: true`;
  - opções `fromColor` e `toColor` (`color`) e `similarity` (`range` 0–100, padrão do original).
- `image-opacity`: `live: true`, opções do original (`range` de opacidade, modo e cor).
- `image-transparent`:
  - `visual: { pick: 'color' }`, `live: true`;
  - opções `color` e `tolerance`.
  - A lógica está dentro do `index.tsx` original: extraia para `service.ts` como função pura `makeTransparent(img: ImageData, color: string, tolerance: number): ImageData`, com o aviso MIT.
- `video-crop`:
  - `visual: { crop: true, media: 'video' }`, `engine: 'ffmpeg'`;
  - o `run` converte as frações do crop para pixels com `input.size` e chama o service do original.

- [ ] **Step 1: Testes que falham.**
  - `makeTransparent` com um pixel igual à cor e um fora da tolerância: o primeiro fica com alfa 0 e o segundo não muda.
  - O service de `change-colors` e o de `change-opacity`: os testes do original, ou o exemplo do `index.tsx`.
  - `video-crop`: crop `{x:0.5,y:0,w:0.5,h:1}` em vídeo 640×360 gera o filtro `crop=320:360:320:0` (args do exec com o executor mockado).
- [ ] **Step 2:** ver falhar.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** ver passar, mais typecheck e lint. No navegador:
  - conta-gotas pega a cor e a prévia atualiza sozinha;
  - recorte de vídeo gera o arquivo recortado.
- [ ] **Step 5:** commits por marco. Push.

### Task 12: Fechamento da leva

- [ ] **Step 1: Contagem.** Um teste confere que `OMNI_MIGRATED` tem 66 chaves (64 ferramentas mais 2 redirecionamentos) e que o menu do sub-app ficou só com o editor.
- [ ] **Step 2: Gates.** Vitest completo, typecheck, lint (baseline) e `pnpm build` (o build não pode puxar nada de CDN; confira o `dist` por `unpkg` e `jsdelivr` com grep).
- [ ] **Step 3: Portal completo** (`docker compose up -d --build`), conferindo no navegador:
  - um endereço antigo `/omni/...` de cada lote redireciona;
  - uma ferramenta de cada lote abre na categoria certa da barra lateral (áudio e vídeo em "Vídeo e áudio");
  - 375px numa ferramenta de texto e numa de vídeo.
- [ ] **Step 4:** apagar `E:\Claude\tmp\omni-tools` e parar os containers.

---

## Decisões tomadas neste plano (o dono pode corrigir)

- **ids:** em inglês, no padrão das ferramentas do it-tools. Quando o nome se repete entre grupos, o grupo entra no id (`rotate-text`, `list-rotate`, `video-rotate`, `image-rotate`). Conferido: nenhum colide com pasta ou rota existente.
- **Áudio e vídeo:** saem de "Calculadoras / Conversores" (onde a categoria `Converters` do OmniTools os põe hoje) e vão para "Vídeo e áudio", com as categorias novas `Audio` e `Video`.
- **`image-rotate`:** usa canvas, não ffmpeg. Assim não baixa 32 MB para girar uma foto, e o resultado é o mesmo.
- **csv-to-xml e csv-to-yaml:** viram redirecionamento para `csv-to-data`, que já cobre XML e YAML. Isso segue a coluna "Virki overlap" da classificação.
- **Editor de imagem:** fica no `/omni/` até a Leva 4, junto com o container.
