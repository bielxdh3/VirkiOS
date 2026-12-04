# imgly/background-removal-js - inventario

**Licenca:** AGPL v3 em LICENSE.md ("GNU Affero General Public License, Version 3"). package.json diz "SEE LICENSE IN LICENSE.md"; README diz que e livre sob AGPL, com licenca comercial sob contato.

## Pacotes

| Pacote | Versao | Onde roda | Runtime de inferencia | Evidencia |
|---|---|---|---|---|
| @imgly/background-removal (packages/web) | 1.8.0 | Navegador | onnxruntime-web 1.31.1 (wasm; webgpu via `onnxruntime-web/webgpu`) | packages/web/package.json; packages/web/src/onnx.ts linhas 12-17 |
| @imgly/background-removal-node (packages/node) | 1.7.1 | Node.js | onnxruntime-node 1.21.0 (CPU; variante GPU comentada) | packages/node/package.json linha 69; packages/node/src/onnx.ts linhas 4-5 |
| @imgly/background-removal-data (packages/web-data) | 1.8.0 | Dados estaticos (wasm + modelos ONNX + resources.json) | - | packages/web-data/package.json; bundle/models |

## Onde os pesos ONNX sao carregados (default)

- **Web:** `publicPath` default = `https://staticimgly.com/@imgly/background-removal-data/${PACKAGE_VERSION}/dist/` (packages/web/src/schema.ts linhas 12-14). Os modelos e o `resources.json` sao buscados via `fetch` a partir dessa URL (packages/web/src/resource.ts linhas 7, 58).
- **Node:** `publicPath` default = `file://<node_modules>/@imgly/background-removal-node/dist/` (packages/node/src/schema.ts linhas 21-22), ou seja, arquivos locais no pacote.
- Para uso offline/self-hosted no web, deve-se configurar `publicPath` para um caminho proprio.
- Modelo: chave `model`, default `medium` (= `isnet_fp16`); alias `large` = `isnet`, `small` = `isnet_quint8`. Modelos presentes em bundle/models: isnet, isnet_fp16, isnet_quint8.

## Backends

| Backend | Pacote | Como e escolhido | Evidencia |
|---|---|---|---|
| WASM (CPU) | web | default: `device: 'cpu'` | packages/web/src/schema.ts linhas 29-31; onnx.ts linha 28 |
| WebGPU | web | `device: 'gpu'` e `caps.webgpu()` suportado | packages/web/src/onnx.ts linhas 25, 16-17 |
| CPU nativo | node | onnxruntime-node (sem seletor de device; GPU comentado) | packages/node/src/onnx.ts linhas 4-5 |

Outras chaves de config relevantes (web): `proxyToWorker` (so funciona com WebGPU; ha um BUG declarado para WASM, onnx.ts linhas 26-27), `fetchArgs` (repassado ao fetch dos modelos), `debug`, `rescale`, `output.format` (png, jpeg, webp, x-rgba8, x-alpha8).
