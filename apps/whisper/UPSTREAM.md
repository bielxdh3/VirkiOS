# whisper.cpp (sub-app em /whisper/)

- Repositorio: https://github.com/ggml-org/whisper.cpp
- Commit fixado: `197887742188b0ca0368e350b6815e57a80e1375` (ARG `WHISPER_SHA` do Dockerfile)
- Licenca: MIT (o codigo nao e copiado para este repo; o Dockerfile o busca no SHA)
- Exemplo: `examples/whisper.wasm`, compilado como no README do exemplo (`emcmake cmake .. && make`)
  com a imagem `emscripten/emsdk` fixada em ARG `EMSDK_IMAGE` (padrao `4.0.10`)
- Arquivos servidos (os mesmos do deploy do upstream): `index.html`, `main.js` (wasm embutido,
  `WHISPER_WASM_SINGLE_FILE=ON`), `helpers.js`, `libmain.js`, `coi-serviceworker.js`
- `patch.mjs` troca a pagina de exemplo por texto em portugues, aplica o cabecalho Virki e as fontes Sora; links discretos levam ao codigo original e ao codigo do Virki, e o rodape mantem as licencas MIT e Sora acessiveis.
- Threads (SharedArrayBuffer): COOP `same-origin` + COEP `require-corp` em `default.conf` (nginx do
  container); `proxy.inc` nao adiciona cabecalhos de isolamento para nao duplicar os do container.
- Menu: `app/src/external-tools/whisper.json`

## Modelos

O `index.html` do upstream baixa os ggml de `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/`.
Aqui eles sao baixados no build (ARG `WHISPER_MODELS`, padrao `tiny base`, multilingues) e servidos em
`/whisper/models/ggml-<nome>.bin`. Exemplos: `--build-arg WHISPER_MODELS="tiny base-q5_1"` ou
`"tiny-q5_1 base-q5_1"` (menores). Os botoes de modelos nao incluidos continuam na pagina e dao 404.
Tamanhos de referencia: tiny 75 MiB, base 142 MiB, tiny-q5_1 31 MiB, base-q5_1 57 MiB.

## Patches no HTML

```sh
sed -i 's#https://huggingface.co/ggerganov/whisper.cpp/resolve/main/#/whisper/models/#g' index.html
```

O prefixo das URLs do mapa `urls` de `loadWhisper` aponta para os modelos locais; o build falha se
sobrar `huggingface.co`. Em seguida, `patch.mjs` substitui a identificacao do exemplo e a navegacao
do upstream pelo cabecalho Virki, preserva o seletor de idioma e os controles de transcricao e move
as licencas MIT e OFL para um rodape discreto. `patch.test.mjs` verifica esse contrato com HTML
isolado antes do build.
