# ConvertX (C4illin/ConvertX) - inventario

**Licenca:** GNU Affero General Public License v3 (LICENSE, primeira linha: "GNU AFFERO GENERAL PUBLIC LICENSE Version 3, 19 November 2007").

Todos os conversores rodam no servidor (Bun + `node:child_process`). Registro central em src/converters/main.ts.

| Conversor (src/converters) | Binario externo | Familias de formato | Onde roda | Alternativa no navegador | Evidencia |
|---|---|---|---|---|---|
| assimp.ts | assimp | Modelos 3D (object) | Servidor | Nao obvia | `execFile(` com "assimp" na linha 125-126 |
| calibre.ts | ebook-convert (Calibre) | Documentos / ebooks | Servidor | Nao obvia | `execFile("ebook-convert"` linha 83 |
| dasel.ts | dasel | Dados estruturados (document: JSON/YAML/TOML/etc.) | Servidor | Nao obvia | `execFile("dasel"` linha 30 |
| djvu.ts | ddjvu | DjVu para outros formatos | Servidor | Nao obvia | `execFile("ddjvu"` linha 23 |
| dvisvgm.ts | dvisvgm | DVI/EPS -> SVG (images) | Servidor | Nao obvia | `execFile("dvisvgm"` linha 34 |
| ffmpeg.ts | ffmpeg | Imagem, audio e video (images, audio, video) | Servidor | Sim: ffmpeg.wasm | `"ffmpeg"` em execFile linha 911; maxBuffer de 64 MB |
| graphicsmagick.ts | gm (GraphicsMagick) | Imagens | Servidor | Parcial (imagens simples via canvas) | `execFile("gm"` linha 324 |
| imagemagick.ts | magick (ImageMagick) | Imagens | Servidor | Parcial (imagens simples via canvas) | `"magick"` linha 483 |
| inkscape.ts | inkscape | Vetor (SVG, EMF, etc.) | Servidor | Parcial (resvg-wasm para SVG) | `execFile("inkscape"` linha 41 |
| libheif.ts | heif-convert | HEIF/HEIC -> imagens | Servidor | Parcial (libheif-js) | `execFile("heif-convert"` linha 23 |
| libjxl.ts | cjxl / djxl | JPEG XL (jxl) | Servidor | Parcial (jxl-wasm) | `"cjxl"` / `"djxl"` linhas 27-31 |
| libreoffice.ts | soffice (LibreOffice) | Documentos, planilhas (calc, text) | Servidor | Nao | `execFile("soffice"` linha 186 |
| markitdown.ts | markitdown | Documentos -> Markdown (document) | Servidor | Nao obvia | `execFile("markitdown", [filePath, "-o", ...])` linha 38 |
| msgconvert.ts | msgconvert | E-mail Outlook .msg (email) | Servidor | Nao obvia | `execFile("msgconvert"` linha 29 |
| pandoc.ts | pandoc | Texto/markup (text) | Servidor | Sim: pandoc.wasm (uso limitado) | `execFile("pandoc"` linha 148 |
| pdftops.ts | pdftops (Poppler) | PDF -> PostScript (document) | Servidor | Nao obvia | `execFile("pdftops"` linha 31 |
| potrace.ts | potrace | Bitmap -> vetor (images) | Servidor | Parcial (JS/wasm de tracing) | `execFile("potrace"` linha 35 |
| resvg.ts | resvg | SVG -> raster (images) | Servidor | Sim: resvg-wasm | `execFile("resvg"` linha 23 |
| vcf.ts | (nao invoca binario; usa parser proprio) | Contatos (vCard/VCF) | Servidor | Sim (parser JS) | `contacts: ["vcf"]` linha 5 |
| vips.ts | vips | Imagens (images) | Servidor | Parcial | `execFile("vips"` linha 124 |
| vtracer.ts | vtracer | Raster -> vetor (images) | Servidor | Parcial (vtracer-wasm) | `execFile("vtracer"` linha 64 |
| xelatex.ts | xelatex (TeX Live) | LaTeX -> PDF (text) | Servidor | Nao | `execFile(` linha 26, import de node:child_process |

## Observacoes
- Conversores com entrada de imagem usam varios binarios (vips, imagemagick, graphicsmagick, inkscape); main.ts escolhe por tipo de arquivo.
- "Alternativa no navegador" e indicativa, baseada apenas em conhecimento geral dos projetos citados, nao verificada no repositorio.
