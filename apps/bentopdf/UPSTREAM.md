# BentoPDF (sub-app em /pdf/)

- Repositorio: https://github.com/alam00000/bentopdf
- Commit fixado: `f1d685bcf607c904f0c6fb385e8048974a2bc8b0` (ARG `BENTOPDF_SHA` do Dockerfile)
- Licenca: AGPL-3.0 (o codigo nao e copiado para este repo; o Dockerfile o busca no SHA, sem modificacoes)
- Build: `BASE_URL=/pdf/`; WASM (PyMuPDF, Ghostscript, CoherentPDF, Tesseract) servidos localmente em `/pdf/wasm/`
  via `VITE_WASM_*_URL`/`VITE_TESSERACT_*` do proprio upstream (ARG `WASM_ORIGIN`, padrao `http://127.0.0.1:8080`)
- Menu: `app/src/external-tools/bentopdf.json`, gerado por `gen-menu.mjs` a partir de `src/js/config/tools.ts` do SHA
