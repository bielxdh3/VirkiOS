# BentoPDF (sub-app em /pdf/)

- Repositorio: https://github.com/alam00000/bentopdf
- Commit fixado: `f1d685bcf607c904f0c6fb385e8048974a2bc8b0` (ARG `BENTOPDF_SHA` do Dockerfile)
- Licenca: AGPL-3.0. O Dockerfile busca o codigo no SHA e aplica `patch.mjs` para trocar o chrome compartilhado por um cabecalho Virki, carregar Sora, respeitar o idioma do Virki e ajustar textos em portugues. O patch tambem preserva o Producer informado ao editar metadados e converte as cores para RGB nas conversoes PDF/A. O cabecalho mostra links discretos para codigo original, codigo do Virki e LICENSE; o rodape mantem as licencas AGPL e Sora acessiveis. O LICENSE original e publicado em `/pdf/LICENSE`.
- Conversoes legadas: WPD usa libwpd WASM (`@file-viewer/renderer-wordperfect@3.4.5`, MPL-2.0/Apache-2.0) e WPS/PUB/VSD usam `@christophervr/ole2@1.5.0` (Apache-2.0, instalado no build Docker) porque o LibreOffice WASM do upstream nao implementa esses filtros. Avisos e licencas ficam em `/pdf/legacy-office-licenses/` e `assets/legacy/`.
- Fonte Sora: `assets/` (Fontsource 5.3.0, SIL Open Font License; texto da licenca junto aos arquivos)
- Verificacao de idioma: `check-locales.mjs` e executado no build Docker para conferir as mensagens do BentoPDF em portugues.
- Build: `BASE_URL=/pdf/`; WASM (PyMuPDF, Ghostscript, CoherentPDF, Tesseract) servidos localmente em `/pdf/wasm/`
  via `VITE_WASM_*_URL`/`VITE_TESSERACT_*` do proprio upstream (ARG `WASM_ORIGIN`, padrao `http://127.0.0.1:8080`)
- Menu: `app/src/external-tools/bentopdf.json`, gerado por `gen-menu.mjs` a partir de `src/js/config/tools.ts` do SHA
