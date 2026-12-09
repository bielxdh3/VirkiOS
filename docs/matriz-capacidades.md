# Matriz de capacidades - Virki OS

Somando as nove fontes, o portal importa **182 itens novos que rodam 100% no navegador**: 112 do BentoPDF, 67 do OmniTools, 1 do MyIP, o CyberChef inteiro em `/cyberchef/` e o Whisper. O it-tools (486 ferramentas) continua como base e já cobre a maior parte de texto, dev, dados, rede, cripto e imagem. Todo o SnapOtter (172) e o ConvertX (22) dependem de servidor, então ficam só em estudo. O mesmo vale para 37 itens do MyIP, 24 do it-tools e 2 do BentoPDF. Os pontos novos mais fortes são PDF (BentoPDF), vídeo e áudio (OmniTools com ffmpeg.wasm) e transcrição (whisper.cpp).

## Fontes

| Fonte | SHA (12) | Licença | Total | Client-side | Servidor/API |
|---|---|---|---|---|---|
| sharevb/it-tools (base) | `e7540163c4ab` | GPL-3.0 | 486 | 462 | 24 |
| BentoPDF | `f1d685bcf607` | AGPL-3.0 | 118 | 116 | 1 (+1 indeterminado) |
| OmniTools | `9244e02923d9` | MIT | 130 | 130 | 0 |
| SnapOtter | `33599eca0d87` | AGPL-3.0 (enterprise comercial) | 172 | 0 | 172 |
| MyIP | `bca3c668bd3b` | AGPL-3.0 | 45 | 8 | 37 |
| CyberChef | `32d7d4e32572` | Apache-2.0 | 506 ops | 504 | 2 |
| ConvertX | `6c4e3eca96b8` | AGPL-3.0 | 22 | 0 | 22 |
| imgly/background-removal-js | `deeac926b28b` | AGPL-3.0 | 1 (pacote web) | 1 | 0 |
| whisper.cpp | `197887742188` | MIT | 1 | 1 | 0 |

SHAs completos (it-tools no branch chore/all-my-stuffs):
```
it-tools   e7540163c4ab5ffab8f7831d3bfb7eee0ad1fc4d
BentoPDF   f1d685bcf607c904f0c6fb385e8048974a2bc8b0
OmniTools  9244e02923d99cde143ddd5b8d761d9ed0997da4
SnapOtter  33599eca0d87214ad3bf698d469418ee39133cc4
MyIP       bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf
CyberChef  32d7d4e3257205120125203034b3b5213cfb0d07
ConvertX   6c4e3eca96b831efae1932bcd77bc9914e514bd4
imgly bg   deeac926b28b16663e445f73c5ebda041c1ab4d4
whisper    197887742188b0ca0368e350b6815e57a80e1375
```

Observações de contagem: MyIP client = 8 itens só no navegador; os 8 "browser para externo" (chamam terceiros) e os 29 de backend próprio entram em servidor/API. CyberChef: só HTTP request e DNS over HTTPS fazem rede. ConvertX: o conversor `vcf` não usa binário, mas também roda no servidor.

## Decisões por família

Legenda: IT = it-tools, BP = BentoPDF, OM = OmniTools, SO = SnapOtter.

### PDF (prioridade)

Regra aplicada: as 9 ferramentas de PDF do IT foram comparadas com o BP ([pdf-it-tools-vs-bentopdf.md](pdf-it-tools-vs-bentopdf.md)); ficam no IT só as que vencem, e o BentoPDF entra com o resto. Todo o PDF do OM (11) e do SO (35) está coberto pelo BP, exceto PDF para EPUB (OM).

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| Juntar (merge) PDF | Sim (Pdf Concatener, qpdf wasm) | BP (modo página com miniaturas) | IT, OM, SO | browser+wasm (cpdf por CDN, espelhar) | importar |
| Comprimir PDF | Sim (PDF Compressor, Ghostscript wasm) | BP (mais opções, wasm ~5x menor, lote) | IT, OM, SO | browser+wasm | importar |
| Proteger / desbloquear PDF | Sim (Encrypt, Decrypt) | IT (permissões finas; trocar AES-128 por 256) | BP, OM, SO | browser+wasm | já coberto |
| Linearizar PDF | Sim | BP (mesmo qpdf + lote; ganho marginal) | IT, SO | browser+wasm | importar |
| Extrair páginas | Sim (Page Extractor) | IT | BP, SO | browser+wasm | já coberto |
| PDF para texto | Sim (PDF Text Extractor) | IT | BP, SO | browser+wasm | já coberto |
| Verificar assinatura | Sim (PDF signature checker) | BP (Validate Signature: integridade, cadeia, RFC 3161) | IT | browser | importar |
| OCR de PDF | Sim (OCRize image and PDF, tesseract.js) | Ambos: BP (PDF pesquisável), IT (imagem para texto) | SO (ocr-pdf, IA no servidor) | browser+wasm | importar BP |
| Dividir, girar, recortar, apagar, reordenar, marca d'água, numerar, carimbos, formulários, metadados, comparar, N-up, booklet etc. | Não | BP | OM (split, rotate, form, editor), SO (equivalentes) | browser / browser+wasm | importar |
| Assinar PDF e assinatura digital | Não | BP | SO sign-pdf | browser | importar |
| Converter de/para PDF (imagens, Office, ebooks, CSV, JSON, Markdown etc.) | Não | BP | OM convert-to-pdf, SO (LibreOffice/Pandoc), ConvertX | browser+wasm (LibreOffice WASM empacotado) | importar |
| PDF para EPUB | Não | OM | nenhuma | browser | importar |
| Editor de PDF, workflow builder, reparo, PDF/A, rasterizar, deskew | Não | BP | SO (repair, pdfa) | browser+wasm | importar |
| Carimbo de tempo (RFC 3161) | Não | - | BP | API externa (TSA) | estudo |
| Editar texto do PDF | Não | - | BP | indeterminado | verificar |
| HTML para PDF | Sim (server) | - | SO html-to-pdf | servidor | estudo |

### Imagem

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| Converter formatos (PNG/JPG/WebP/SVG), HEIC, ICO | Sim | IT | OM convert-to-jpg/webp, convert-jpg-to-png, SO, ConvertX | browser+wasm | já coberto |
| Redimensionar, cortar, marca d'água, EXIF, remover EXIF, inverter cor, comparar, favicon, imagem para SVG | Sim | IT | OM, SO | browser / wasm | já coberto |
| Compressor de imagem (inclui PNG) | Não | OM (compress; compress-png é a mesma função) | SO compress | browser | importar |
| Girar imagem, dividir imagem | Não | OM | SO rotate, split | browser (rotate usa wasm) | importar |
| Trocar cores, opacidade, criar transparente | Não | OM | SO adjust/replace color | browser | importar |
| Editor de imagem geral | Não | OM | - | browser | importar |
| Filtros, colagem, upscale por IA, restauração, eraser, colorização, rosto/PII, passport photo, etc. | Não | - | SO (40 sharp + 22 IA) | servidor | estudo |

### Vídeo e áudio

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| GIF para MP4 | Sim | IT | SO gif-to-video | browser+wasm | já coberto |
| Cortar (trim), juntar, redimensionar, recortar, girar, virar, loop, velocidade, comprimir, adicionar áudio ao vídeo | Não | OM (ffmpeg.wasm) | SO (44 ffmpeg), ConvertX | browser+wasm | importar |
| Vídeo para GIF, imagens para GIF, velocidade de GIF | Não | OM | SO | browser+wasm | importar |
| Converter, cortar, juntar, loop, velocidade, extrair áudio | Não | OM | SO, ConvertX | browser+wasm | importar |
| Normalizar, reduzir ruído, pitch, fade, silêncio, legendas (burn/embed/converter), estabilizar, vídeo para frames, metadados | Não | - | SO | servidor (ffmpeg) | estudo |
| Testes de som e microfone | Sim | IT | - | browser | já coberto |

Módulo YouTube local (planejado):
- **Cortar clipe de vídeo local:** coberto por OM `video/trim` (ffmpeg.wasm). Entra como importar.
- **Extrair frames de vídeo local:** nenhuma fonte tem versão no navegador (SO `video-to-frames` é servidor). Lacuna: precisa de código novo (canvas ou ffmpeg.wasm já presente no OM).
- **Baixar thumbnail do YouTube:** nenhuma fonte cobre. Lacuna: ferramenta simples a escrever; o Multi link downloader do IT depende de proxy (API externa).

### Remover fundo

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| Remover fundo de imagem | Sim (Remove Image Background, transformers ONNX/WASM) | IT | OM remove-background, imgly (AGPL; pesos em CDN externa), SO (IA servidor) | browser+wasm (modelo baixado do Hugging Face) | já coberto |
| Substituir/desfocar fundo, remover fundo de GIF | Não | - | SO | servidor (IA) | estudo |

Execução comprovada no navegador (09/12): RMBG-1.4 (CPU/WASM) removeu o fundo de uma foto de amostra, com preview e download. Só o modelo veio do Hugging Face; a imagem não saiu do navegador. Detalhes em [testes-navegador.md](testes-navegador.md).

### OCR

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| OCR de imagem e PDF | Sim (tesseract.js) | IT | OM image-to-text, BP OCR PDF, SO ocr/ocr-pdf | browser+wasm | já coberto |
| OCR de fórmula matemática | Sim (Math OCR) | IT | - | browser+wasm | já coberto |

### Transcrição

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| Transcrever áudio local | Não | whisper.cpp (`examples/whisper.wasm`, MIT; pesos ggml baixados à parte, em geral do Hugging Face) | SO transcribe-audio e auto-subtitles (IA no servidor) | browser+wasm | importar |

Execução comprovada no navegador (09/12): em `/whisper/`, o modelo tiny, servido pelo próprio portal, transcreveu 12 s de áudio em português em 8,6 s, sem nenhuma requisição externa. Detalhes em [testes-navegador.md](testes-navegador.md).

### Rede e IP

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| Calculadora de sub-rede / IP | Sim (IPv4/IPv6 subnet, CIDR, ranges) | IT | MyIP IP calculator | browser | já coberto |
| Info do navegador / dispositivo | Sim (Device information) | IT | MyIP browser info | browser | já coberto |
| MAC lookup | Sim | IT | MyIP MAC checker (backend com base IEEE) | browser | já coberto |
| Whois, DNS, DNSBL, geolocalização de IP, meu IP | Sim (API externa) | IT | MyIP (backend e APIs) | API externa | estudo |
| Checklist de segurança | Não | MyIP | - | browser | importar |
| Ping, MTR, teste de velocidade, WebRTC leak, DNS leak, adblock, conectividade, ASN, BGP, blocklist | Não (ping do IT é servidor) | - | MyIP | API externa / backend | estudo |

### Conversão de documentos

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| Markdown, HTML, DOCX, EPUB, dados | Sim (Markdown to DOCX, Epub to Markdown, HTML to markdown etc.) | IT | SO (Pandoc), ConvertX | browser | já coberto |
| Office, ebooks e formatos legados para PDF | Não | BP | SO, ConvertX (LibreOffice, Calibre) | browser+wasm | importar (ver PDF) |
| .msg do Outlook | Sim (Outlook MSG Parser) | IT | ConvertX msgconvert | browser | já coberto |
| DjVu, 3D (assimp), LaTeX, PostScript, markitdown, vCard | Não | - | ConvertX | servidor | estudo |

### Texto, dev e dados

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| JSON, XML, YAML, TOML, SQL, Markdown, regex, diff, hash, UUID, unidades, datas, cheatsheets | Sim (centenas) | IT | OM json (9), xml (2), SO, CyberChef | browser | já coberto |
| CSV: separador, linhas para colunas, CSV para TSV/XML/YAML, TSV para JSON, transpor, inserir/trocar colunas, registros incompletos | Parcial (CSV to JSON, Csv to Data) | OM | SO csv | browser | importar |
| Listas: duplicar, mais frequentes, agrupar, girar, embaralhar, truncar, wrap/unwrap | Parcial (List converter) | OM | - | browser | importar |
| Texto: censurar, palíndromo, extrair e-mails, substring, caracteres ocultos, join/split, repetir, reverter, rot13, tabela-texto, truncar etc. | Parcial | OM | - | browser | importar |
| Números e tempo: sequência, gerar números, número por extenso, soma, ano bissexto, timestamp Discord, truncar hora | Não | OM | - | browser | importar |
| Traduzir texto | Sim (transformers) | IT | - | browser+wasm | já coberto |

### CyberChef

Fica inteiro em `/cyberchef/`, sem dedup por operação. Sobreposições no nível de categoria com o IT: Hashing, Encryption/Encoding, Public Key, Data format, Networking (parsers de IP/URL), Date/Time, Compression, Code tidy, Extractors, Forensics, Arithmetic/Logic e Language. Multimedia e Flow control não têm par no IT.

| Capacidade | Já no IT? | Fonte escolhida | Outras (descartadas) | Onde roda | Decisão |
|---|---|---|---|---|---|
| 504 operações locais (16 categorias) | Sobreposição por categoria | CyberChef | - | browser | importar (app inteiro) |
| HTTP request, DNS over HTTPS | Não | - | CyberChef | navegador chamando rede externa | estudo |

## A importar (client-side novo)

Total: **182** (BentoPDF 112, OmniTools 67, MyIP 1, CyberChef 1 app inteiro, whisper.cpp 1).

### BentoPDF (112)

- **Trocados do IT (5):** Merge PDF, Compress PDF, Linearize PDF, Validate Signature, OCR PDF.

- **Populares (9):** PDF Workflow Builder, PDF Multi Tool, Split PDF, PDF Editor, JPG to PDF, Sign PDF, Crop PDF, Duplicate & Organize, Delete Pages.
- **Seguro (5):** Change Permissions, Digital Signature, Flatten PDF, Remove Metadata, Sanitize PDF.
- **Converter de PDF (15):** Extract Images, PDF to BMP, CBZ, CSV, Excel, Greyscale, JPG, JSON, Markdown, PNG, SVG, TIFF, WebP, Word, Prepare PDF for AI.
- **Otimizar e reparar (8):** Deskew PDF, Fix Page Size, Font to Outline, PDF to PDF/A, Page Dimensions, Rasterize PDF, Remove Restrictions, Repair PDF.
- **Converter para PDF (32):** BMP, CBZ, CSV, EPUB, Email, Excel, FB2, HEIC, Images, JSON, MOBI, Markdown, ODG, ODP, ODS, ODT, PNG, PSD, PUB, Pages, PowerPoint, RTF, SVG, TIFF, Text, VSD, WPD, WPS, WebP, Word, XML, XPS (cada um "X to PDF").
- **Organizar (21):** Add Attachments, Add Blank Page, Alternate & Mix Pages, Combine to Single Page, Compare PDFs, Divide Pages, Duplex Collate, Edit Attachments, Edit Metadata, Extract Attachments, Extract Tables, N-Up PDF, PDF Booklet, PDF OCG, PDF Overlay, PDFs to ZIP, Posterize PDF, Reverse Pages, Rotate PDF, Rotate by Custom Degrees, View Metadata.
- **Editar e anotar (17):** Add Page Labels, Add Stamps, Add Watermark, Adjust Colors, Background Color, Bates Numbering, Change Text Color, Create PDF Form, Edit Bookmarks, Header & Footer, Invert Colors, PDF Form Filler, Page Numbers, Remove Annotations, Remove Blank Pages, Scanner Effect, Table of Contents.

### OmniTools (67)

- **CSV (10):** change separator, rows to columns, CSV to TSV, CSV to XML, CSV to YAML, find incomplete records, insert columns, swap columns, transpose, TSV to JSON.
- **Conversores (2):** audio converter, video to GIF.
- **Áudio (5):** change speed, extract audio, loop, merge, trim.
- **Número (4):** arithmetic sequence, generate, number to words, sum.
- **PDF (1):** PDF to EPUB.
- **Listas (8):** duplicate, find most popular, group, rotate, shuffle, truncate, unwrap, wrap.
- **Imagem (7):** change colors, change opacity, compress (cobre também compress-png), create transparent, editor, rotate, split.
- **Vídeo (12):** add audio, change speed, compress, crop, flip, GIF change speed, images to GIF, loop, merge, resize, rotate, trim.
- **Tempo (3):** check leap years, Discord timestamp, truncate clock time.
- **Texto (15):** censor, create palindrome, email extractor, extract substring, hidden character detector, join, palindrome, randomize case, repeat, reverse, rot13, rotate, split, table-text converter, truncate.

### Outras

- **MyIP (1):** Security checklist.
- **CyberChef (1):** aplicativo inteiro em `/cyberchef/` (504 operações locais).
- **whisper.cpp (1):** transcrição local de áudio (whisper.wasm).
- **SnapOtter, ConvertX, imgly bg-removal:** 0 (tudo coberto ou só servidor).

## Estudo (servidor ou API)

| Grupo | Qtde | O que precisa |
|---|---|---|
| SnapOtter: imagem (sharp, exiftool) | 43 | backend Node, binário exiftool |
| SnapOtter: IA de imagem (upscale, restauração, colorização, eraser, rosto/PII, passport photo, substituir fundo, canvas, crop inteligente etc.) | 22 | sidecar Python com modelos de IA |
| SnapOtter: vídeo e áudio (ffmpeg) | 46 | binário ffmpeg no servidor (a maioria tem par client-side no OM; sem par: ruído, normalizar, pitch, silêncio, estabilizar, legendas, frames, metadados) |
| SnapOtter: PDF e documentos | 40 | qpdf, pdfcpu, Ghostscript, LibreOffice, Pandoc, Python (quase tudo já coberto pelo BP; sem par: redact, OCR por IA) |
| SnapOtter: JS no servidor (CSV, XML, YAML, ZIP, QR, SVG, base64 etc.) e Playwright (HTML para imagem) | 18 | Node, Chromium para HTML to Image; o restante já coberto no IT/OM |
| ConvertX (22 conversores) | 22 | binários: ffmpeg, ImageMagick, GraphicsMagick, vips, Inkscape, LibreOffice, Calibre, Pandoc, assimp, dasel, ddjvu, dvisvgm, libheif, libjxl, markitdown, msgconvert, pdftops, potrace, resvg, vtracer, xelatex; vcf com parser próprio no servidor |
| MyIP: browser para terceiros (Globalping ping/MTR, rule test, adblock, speed test Cloudflare, WebRTC STUN, DNS leak, conectividade) | 8 | API externa (Globalping, Cloudflare, STUN, hosts de analytics) |
| MyIP: backend próprio e proxies (consulta IP, ASN, BGP, whois, DNS resolver, OONI, blocklist, mapa, relatórios, conta) | 29 | backend do MyIP, chaves de API (Cloudflare, Google Maps, IPCheck.ing), bases MaxMind/CAIDA, KV da Cloudflare |
| it-tools: servidor (8) | 8 | HTML to PDF, DNS Propagation Tester, DNS Tester, HTTPS Tester, Docker Image Downloader, Ping, TCP/UDP Port Tester, URL Redirection Checker: backend companheiro |
| it-tools: API externa (16) | 16 | Short Urls Expander, yaml-viewer, json-viewer, Font Compare, API Tester, GitIgnore Generator, Cloudflare DNS/RDAP Queries, DNS Queries, DNSBL Checker, IP Geo Location, Multi link downloader, My IP Address, Websocket tester, Currency Converter, Explain Shell Command, Online Dictionary: APIs de terceiros ou proxy CORS |
| BentoPDF: Timestamp PDF | 1 | TSA externa (FreeTSA) e proxy CORS |
| CyberChef: HTTP request, DNS over HTTPS | 2 | rede externa a partir do navegador |

Os 24 do it-tools já vêm na base: manter desligados no portal até o estudo.

## Pontos a verificar

1. **WASM e modelos por CDN:** verificado em [wasm-cdn.md](wasm-cdn.md). O it-tools já empacota Ghostscript, QPDF, Tesseract (eng/chi_sim), ONNX e FFmpeg. O BentoPDF busca PyMuPDF, Ghostscript e CoherentPDF no jsDelivr, mas aceita override por env (`VITE_WASM_*`). O OmniTools tem URLs fixas no código (ffmpeg no unpkg, gs-worker.wasm no b-cdn, worker do pdf.js no cdnjs) e precisa de edição. Modelos (Hugging Face, ggml do whisper, ONNX do imgly) são o maior custo de auto-hospedagem.
2. **Modelos baixados em uso:** Remove Image Background, Math OCR e Text Translator do IT buscam modelos no Hugging Face (ou em `models-url`); o OCR do IT e do BP busca dados de idioma por CDN (configurável); o imgly usaria `staticimgly.com` (descartado). Whisper também precisa dos pesos ggml, em geral 75 a 150 MB nos modelos tiny e base (valor de memória, não verificado).
3. **Indeterminado:** BentoPDF Edit PDF Text (motor não confirmado), fora da lista de importação até testar.
4. **Classificações inferidas:** HEIC Converter do IT (libheif inferido, node_modules ausente); lista do ConvertX "alternativa no navegador" baseada em conhecimento geral, não verificada no repo.
5. **Cobertura presumida entre OM e IT** (não testada, pelos nomes): CSV (Csv to Data pode já converter para XML/YAML), listas (List converter pode cobrir sort, reverse, unique), conversões de hora (Duration Calculator e Many Units Converter), `number/generate` e `number/sum` (podem coincidir com Math evaluator e Random numbers generator).
6. **PDF duplicado entre BP e IT:** comparado em [pdf-it-tools-vs-bentopdf.md](pdf-it-tools-vs-bentopdf.md). Merge, compress, linearize e assinatura passam para o BP; OCR fica nos dois; protect/unlock, extrair páginas e texto ficam no IT.
7. **Sobreposição interna do BP:** JPG to PDF, PNG to PDF, WebP to PDF, BMP, TIFF, HEIC e Images to PDF fazem quase a mesma função; unificar na interface.
8. **Whisper:** `examples/whisper.wasm` é um exemplo; confirmar o empacotamento e se exige cross-origin isolation (threads em wasm) no servidor.
9. **Licenças:** BP, SO, MyIP, ConvertX e imgly são AGPL-3.0 (rede obriga a oferecer o código) e o it-tools é GPL-3.0; o `packages/enterprise` do SnapOtter é comercial e não deve ser usado.
10. **Módulo YouTube:** extrair frames e baixar thumbnail não têm fonte; o thumbnail do YouTube também pode esbarrar em CORS ao salvar via canvas.
11. **Contagem do SnapOtter:** o inventário diz 172 ferramentas, mas a soma por motor dá 169 (grupos acima); diferença de 3 não explicada.
