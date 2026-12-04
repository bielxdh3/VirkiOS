# Estudos de servidor e API: grupos de decisão

Escopo: os **257 itens server-side** das cinco fontes: SnapOtter 172, ConvertX 22, MyIP 37 (8 chamam terceiros do navegador e 29 usam backend próprio), it-tools 24 e BentoPDF 2.

Fontes: `docs/matriz-capacidades.md` e `docs/inventario/*.md`. Nada foi executado. As contagens vêm dos inventários. Onde o doc não diz, está escrito "não levantado".

## Tabela-resumo

| # | Grupo | Itens | Exige | Licença | Decisão |
|---|---|---|---|---|---|
| G1 | Imagem com sharp/exiftool (SnapOtter) | 43 | Node + sharp; binário exiftool | AGPL-3.0 | pendente |
| G2 | IA de imagem (SnapOtter) | 18 | Sidecar Python com modelos de IA (rembg, onnxruntime, torch, opencv, mediapipe) | AGPL-3.0 | pendente |
| G3 | OCR e fala por IA (SnapOtter) | 4 | Sidecar Python (faster-whisper); modelos do Hugging Face | AGPL-3.0 | pendente |
| G4 | Vídeo e áudio com ffmpeg (SnapOtter 46 + ConvertX 1) | 47 | Binários ffmpeg e ffprobe | AGPL-3.0 | pendente |
| G5 | PDF com qpdf, pdfcpu e Ghostscript (SnapOtter) | 20 | Binários qpdf, pdfcpu, Ghostscript | AGPL-3.0 | pendente |
| G6 | PDF com Python e mupdf (SnapOtter) | 10 | Sidecar Python doc_*.py; mupdf WASM no Node | AGPL-3.0 | pendente |
| G7 | Office, ebooks e Markdown (SnapOtter 10 + ConvertX 4) | 14 | LibreOffice (soffice), Pandoc, Calibre, markitdown | AGPL-3.0 | pendente |
| G8 | Imagem e vetor com binários (ConvertX) | 9 | ImageMagick, GraphicsMagick, libvips, Inkscape, resvg, potrace, vtracer, libheif, libjxl | AGPL-3.0 | pendente |
| G9 | Formatos legados e científicos (ConvertX) | 5 | ddjvu, dvisvgm, TeX Live (xelatex), Poppler (pdftops), assimp | AGPL-3.0 | pendente |
| G10 | Dados, contatos e e-mail (ConvertX) | 3 | dasel, msgconvert (vcf usa parser próprio) | AGPL-3.0 | pendente |
| G11 | Utilitários JS no servidor (SnapOtter) | 19 | Node e bibliotecas JS (papaparse, fast-xml-parser, js-yaml, archiver, svgo, qrcode, bwip-js, zxing-wasm etc.) | AGPL-3.0 | pendente |
| G12 | HTML para PDF ou imagem com Chromium (SnapOtter 2 + it-tools 1) | 3 | Chromium headless (Playwright no SnapOtter, puppeteer no it-tools); backend em localhost:3000 | AGPL-3.0 (SnapOtter); GPL-3.0 (it-tools) | pendente |
| G13 | Rede com backend companheiro (it-tools) | 6 | Backend sharevb/network-utils-ws (localhost:8000); bridge sharevb/ws-tcp-udp-bridge | GPL-3.0; backends não levantado | pendente |
| G14 | MyIP com backend próprio | 29 | Backend MyIP; chaves Cloudflare, Google Maps e IPCheck.ing; bases MaxMind e CAIDA; Cloudflare KV | AGPL-3.0 | pendente |
| G15 | MyIP: testes que chamam terceiros pelo navegador | 8 | Nada no servidor; depende de Globalping, Cloudflare, servidores STUN e hosts de analytics | AGPL-3.0 | pendente |
| G16 | Consultas DNS e IP em APIs públicas (it-tools) | 5 | Só internet; cloudflare-dns.com, rdap.org, ipinfo.io, ipify | GPL-3.0; APIs não levantado | pendente |
| G17 | Downloaders e proxies (it-tools) | 3 | Backend docker-image-download-server (localhost:3000); proxy CORS | GPL-3.0; proxies não levantado | pendente |
| G18 | Chamadas a URL informada pelo usuário (it-tools) | 3 | Só internet; o navegador chama a URL digitada | GPL-3.0 | pendente |
| G19 | Catálogos e iframes de terceiros (it-tools) | 6 | Só internet; jsDelivr, schemastore, GitHub, explainshell.com, wiktionary | GPL-3.0 | pendente |
| G20 | BentoPDF: carimbo de tempo e editar texto | 2 | TSA externa (FreeTSA) pelo proxy da BentoPDF; motor de edição não confirmado | AGPL-3.0 | pendente |

Soma: 43+18+4+47+20+10+14+9+5+3+19+3+6+29+8+5+3+3+6+2 = 257.

## Grupos

Em todos os grupos do SnapOtter e do ConvertX, o arquivo sai do navegador: o frontend do SnapOtter envia tudo para `POST /api/v1/tools/...`, e o ConvertX roda todos os conversores no servidor.

### G1. Imagem com sharp/exiftool (SnapOtter), 43 itens
- Exemplos: Resize, Crop, Compress, Convert, Watermark, Strip Metadata (exiftool), Edit Metadata, Collage, Favicon, Histogram.
- Exige: Node com sharp; binário exiftool para os 3 itens com EXIF (strip-metadata, edit-metadata, info).
- Licença: AGPL-3.0. O `packages/enterprise` do SnapOtter é comercial e não deve ser usado.
- Risco e custo: a imagem sai do navegador. Recursos de CPU e memória do servidor. Custo de hospedagem não levantado.
- Alternativa client-side: a matriz indica que IT e OM cobrem redimensionar, cortar, girar, EXIF, compressão, trocar cores, favicon e dividir. Filtros, colagens e alguns outros não têm alternativa na matriz.
- Decisão do Owner: pendente.

### G2. IA de imagem (SnapOtter), 18 itens
- Exemplos: Remove Background, Remove GIF Background, Image Upscaling, Object Eraser, Blur Faces & PII, Smart Crop, Face Enhancement, AI Colorization, Photo Restoration, Passport Photo, AI Canvas Expand, Background Replace, Blur Background.
- Exige: sidecar Python com rembg, onnxruntime, torch, opencv, mediapipe (conforme o modelo). Modelos baixados do Hugging Face na instalação. GPU não levantado.
- Licença: AGPL-3.0.
- Risco e custo: a foto sai do navegador. Os itens de rosto e PII (Blur Faces, Passport Photo) são os mais sensíveis. Recursos: CPU, RAM e possivelmente GPU; quantidade não levantada.
- Alternativa client-side: Remove Background já está no IT (transformers ONNX/WASM). Substituir fundo, desfocar fundo e remover fundo de GIF não têm alternativa na matriz. Upscale, restauração e os demais também não.
- Decisão do Owner: pendente.

### G3. OCR e fala por IA (SnapOtter), 4 itens
- Itens: Extract Text from Image (ocr), PDF OCR (ocr-pdf), Transcribe Audio, Auto Subtitles.
- Exige: sidecar Python com faster-whisper; dados de modelos do Hugging Face.
- Licença: AGPL-3.0.
- Risco e custo: áudio e documentos saem do navegador. Recursos não levantados.
- Alternativa client-side: OCR de imagem e PDF já está no IT (tesseract.js). BentoPDF tem OCR de PDF. Transcrição local com whisper.cpp está na matriz como "importar" (pesos ggml de 75 a 150 MB nos modelos tiny e base, valor não verificado).
- Nota: a matriz conta estes 4 dentro dos "22 de IA de imagem". Aqui foram separados.
- Decisão do Owner: pendente.

### G4. Vídeo e áudio com ffmpeg (SnapOtter 46 + ConvertX 1), 47 itens
- Exemplos: Convert Video, Compress Video, Trim, Resize, Stabilize Video, Noise Reduction, Normalize Audio, Pitch Shift, Burn Subtitles, Video to Frames. O ConvertX entra com o conversor ffmpeg (imagem, áudio e vídeo).
- Exige: binários ffmpeg e ffprobe no servidor. Limite de buffer de 64 MB no conversor do ConvertX.
- Licença: AGPL-3.0 (SnapOtter e ConvertX). Licença do ffmpeg não levantado.
- Risco e custo: vídeos grandes sobem ao servidor. Recursos de CPU e disco; tempos de processamento não levantados.
- Alternativa client-side: OM com ffmpeg.wasm cobre cortar, juntar, redimensionar, recortar, girar, inverter, loop, velocidade, comprimir, adicionar áudio, GIF e extrair áudio. Sem alternativa na matriz: normalizar, reduzir ruído, pitch, fade, silêncio, legendas (burn, embed, converter), estabilizar, vídeo para frames e metadados.
- Decisão do Owner: pendente.

### G5. PDF com qpdf, pdfcpu e Ghostscript (SnapOtter), 20 itens
- qpdf (11): Merge PDF, Split PDF, Rotate PDF, Extract Pages, Remove Pages, Organize PDF, PDF Multi-Tool, Protect PDF, Unlock PDF, Repair PDF, Web-Optimize (linearize).
- pdfcpu (6): Crop PDF, Resize PDF Pages, Pages Per Sheet (N-up), Booklet, Watermark PDF, PDF Page Numbers.
- Ghostscript (3): Compress PDF, Grayscale PDF, PDF/A Converter.
- Exige: binários qpdf, pdfcpu e Ghostscript.
- Licença: AGPL-3.0 (SnapOtter). Licenças dos binários não levantadas.
- Risco e custo: PDFs com dados pessoais saem do navegador. Recursos de CPU e disco.
- Alternativa client-side: BentoPDF cobre quase todos (merge, compress, linearize e outros, com qpdf-wasm e Ghostscript WASM). A matriz manda o PDF para o BentoPDF.
- Decisão do Owner: pendente.

### G6. PDF com Python e mupdf (SnapOtter), 10 itens
- Python sidecar doc_*.py (9): Flatten PDF, Redact PDF, Sign PDF, PDF to Text, PDF to Markdown, PDF to Word, PDF Metadata, Markdown to PDF, Convert Font.
- mupdf WASM no Node (1): PDF to Image.
- Exige: sidecar Python; dependências do doc_*.py não levantadas. mupdf roda no Node.
- Licença: AGPL-3.0.
- Risco e custo: documentos saem do navegador. Recursos não levantados.
- Alternativa client-side: BentoPDF cobre flatten, sign, PDF to Text, PDF to Word, PDF to Markdown, Markdown to PDF. Redact não tem alternativa na matriz. Convert Font não está no BentoPDF e não tem alternativa levantada. PDF to Image tem alternativa no BentoPDF (PDF to JPG, PNG etc.).
- Decisão do Owner: pendente.

### G7. Office, ebooks e Markdown (SnapOtter 10 + ConvertX 4), 14 itens
- SnapOtter LibreOffice (6): Convert Document, Convert Presentation, Convert Spreadsheet, Excel to PDF, Word to PDF, PowerPoint to PDF.
- SnapOtter Pandoc (4): Markdown to Word, Markdown to HTML, Convert from EPUB, Convert to EPUB.
- ConvertX (4): libreoffice, calibre (ebook-convert), pandoc, markitdown.
- Exige: LibreOffice (soffice) headless; Pandoc; Calibre; markitdown.
- Licença: AGPL-3.0 (SnapOtter e ConvertX). Licenças do LibreOffice, Pandoc, Calibre e markitdown não levantadas.
- Risco e custo: documentos de escritório saem do navegador. Recursos de CPU e disco; LibreOffice tem custo de memória e instalação não levantado.
- Alternativa client-side: BentoPDF converte Office, ebooks e formatos para PDF com LibreOffice WASM (empacotado). IT cobre Markdown para DOCX e EPUB para Markdown. Não há alternativa levantada para to-epub e markdown-to-html.
- Decisão do Owner: pendente.

### G8. Imagem e vetor com binários (ConvertX), 9 itens
- Itens: imagemagick, graphicsmagick, vips, inkscape, resvg, potrace, vtracer, libheif, libjxl.
- Exige: os nove binários (magick, gm, vips, inkscape, resvg, potrace, vtracer, heif-convert, cjxl/djxl).
- Licença: AGPL-3.0 (ConvertX). Licenças dos binários não levantadas.
- Risco e custo: imagens saem do navegador. Recursos de CPU e memória.
- Alternativa client-side: o próprio ConvertX cita alternativas parciais em WASM (resvg-wasm, libheif-js, jxl-wasm, vtracer-wasm). A matriz marca como já coberto: formatos de imagem, HEIC, SVG e imagem para SVG (IT, OM).
- Observação: boa parte deste grupo duplica o que já está no portal. Decidir se ainda precisa de servidor.
- Decisão do Owner: pendente.

### G9. Formatos legados e científicos (ConvertX), 5 itens
- Itens: DjVu (ddjvu), DVI/EPS para SVG (dvisvgm), LaTeX para PDF (xelatex), PostScript (pdftops, Poppler), 3D (assimp).
- Exige: ddjvu, dvisvgm, TeX Live (xelatex), Poppler, assimp. Tamanho do TeX Live não levantado.
- Licença: AGPL-3.0 (ConvertX).
- Risco e custo: arquivos saem do navegador. TeX Live é uma instalação grande.
- Alternativa client-side: a matriz marca "Não" ou "não obvia" para todos.
- Decisão do Owner: pendente.

### G10. Dados, contatos e e-mail (ConvertX), 3 itens
- Itens: dasel (JSON, YAML, TOML), vcf (vCard, parser próprio no servidor), msgconvert (Outlook .msg).
- Exige: dasel e msgconvert. vcf não precisa de binário.
- Licença: AGPL-3.0.
- Risco e custo: contatos e e-mails saem do navegador. Recursos baixos.
- Alternativa client-side: JSON, XML, YAML e TOML já cobertos no IT. vcf tem parser JS (ConvertX). Outlook MSG Parser já está no IT.
- Decisão do Owner: pendente.

### G11. Utilitários JS no servidor (SnapOtter), 19 itens
- Exemplos: CSV to JSON, CSV to Excel, Split CSV, Merge CSVs, JSON to XML, XML to CSV, YAML/JSON, Create ZIP, Extract ZIP, Optimize SVG, QR Generator, Barcode Reader, Barcode Generator, Image to SVG (vectorize), Base64, Convert Case, Proportion e Aspect Ratio Calculator, Merge Text Files.
- Exige: Node e as bibliotecas JS (papaparse, exceljs, fast-xml-parser, js-yaml, archiver, yauzl, svgo, qrcode, bwip-js, zxing-wasm, @neplex/vectorizer).
- Licença: AGPL-3.0.
- Risco e custo: dados saem do navegador. Recursos baixos.
- Alternativa client-side: a matriz diz que o restante já está coberto no IT e no OM. O grupo tem 19 itens; a matriz citava 18 contando o Playwright, que aqui está em G12.
- Decisão do Owner: pendente.

### G12. HTML para PDF ou imagem com Chromium (SnapOtter 2 + it-tools 1), 3 itens
- SnapOtter: HTML to Image (Playwright/Chromium); HTML to PDF (sidecar Python; motor exato não levantado).
- it-tools: HTML to PDF (backend sharevb/puppeteer-htmltopdf, rotas `/pdf/url` e `/pdf/html`, default localhost:3000).
- Exige: Chromium headless (Playwright e puppeteer). Backend do it-tools fora do repo.
- Licença: AGPL-3.0 (SnapOtter); GPL-3.0 (it-tools); backend do it-tools não levantado.
- Risco e custo: HTML e URLs passam pelo servidor. Chromium consome RAM e CPU. Atenção: o it-tools e o Docker Image Downloader (G17) usam localhost:3000 por padrão.
- Alternativa client-side: a matriz marca "estudo" sem alternativa. Não levantado se há opção no navegador.
- Decisão do Owner: pendente.

### G13. Rede com backend companheiro (it-tools), 6 itens
- Itens: Ping, TCP/UDP Port Tester, DNS Propagation Tester, DNS Tester, HTTPS Tester, URL Redirection Checker.
- Exige: backend sharevb/network-utils-ws (default localhost:8000, repo fora deste). TCP/UDP exige também o bridge sharevb/ws-tcp-udp-bridge.
- Licença: GPL-3.0 (it-tools). Licença e stack dos backends não levantadas.
- Risco e custo: o servidor faz as conexões e pings, então os alvos passam por ele. Há risco de uso indevido, como varredura de portas. Recursos baixos.
- Alternativa client-side: a matriz diz que o Ping do IT é de servidor. Sem alternativa levantada.
- Decisão do Owner: pendente.

### G14. MyIP com backend próprio, 29 itens
- Com API de terceiros (23): DNS resolver, censorship check (OONI), service status, whois, ASN profile, invisibility test, enhanced DNS leak, IP blocklist, persona check (IPCheck.ing, exige conta), consulta IP (iplocate, ip-api.com, BigDataCloud, ipapi.is, IP2Location, IPCheck.ing), ASN info e history (Cloudflare Radar, RIPEstat), ASN quality e traffic (Cloudflare Radar), mapa (Google Static Maps), Pulse BGP, compartilhar e ver relatório (Cloudflare KV), estrelas do GitHub.
- Sem API externa (6): MAC checker (base IEEE), bulk lookup (MaxMind local), ASN connectivity (CAIDA local), conta e sincronização, configurações, MaxMind GeoLite2 (MMDB local).
- Exige: backend do MyIP; chaves de API (Cloudflare, Google Maps, IPCheck.ing com chave do sistema); bases MaxMind e CAIDA; Cloudflare KV para relatórios. Runtime do backend não levantado.
- Licença: AGPL-3.0. Se o serviço for oferecido pela rede, a matriz indica que é preciso oferecer o código.
- Risco e custo: o backend recebe o IP do usuário e envia a terceiros. O repo também tem telemetria (Sentry, PostHog) e login (Firebase/Google). Não foram contados, mas valem avaliação se o backend for hospedado.
- Alternativa client-side: IT cobre calculadora de sub-rede, info do navegador e MAC lookup. Whois, DNS, DNSBL, geolocalização e "meu IP" não têm alternativa além do IT (API externa).
- Decisão do Owner: pendente.

### G15. MyIP: testes que chamam terceiros pelo navegador, 8 itens
- Itens: Ping test (Globalping), MTR test (Globalping), Rule test (cdn-cgi/trace do site), Adblock test (cerca de 40 hosts de analytics e anúncios), Speed test (speed.cloudflare.com), WebRTC (STUN do Google e da Cloudflare), DNS leak básico (bash.ws, browserleaks, ipleak e outros), teste de conectividade (sites listados).
- Exige: nada no servidor do usuário; depende da disponibilidade de Globalping, Cloudflare, servidores STUN e dos hosts de terceiros.
- Licença: AGPL-3.0 (código do MyIP).
- Risco e custo: o IP do usuário vai direto a terceiros. O adblock test contata hosts de Google, Meta e Hotjar, entre outros. Sem custo de servidor.
- Alternativa client-side: a matriz não cita alternativa.
- Decisão do Owner: pendente.

### G16. Consultas DNS e IP em APIs públicas (it-tools), 5 itens
- Itens: Cloudflare DNS/RDAP Queries, DNS Queries (DoH), DNSBL Checker (DoH pela Cloudflare), IP Geo Location (ipinfo.io), My IP Address (ipify).
- Exige: só internet; o navegador chama diretamente cloudflare-dns.com, rdap.org, ipinfo.io e api4/api6.ipify.org.
- Licença: GPL-3.0 (it-tools). Termos das APIs não levantados.
- Risco e custo: domínios e IPs consultados vão a terceiros. Sem custo de servidor próprio; custo de limite de uso das APIs não levantado.
- Alternativa client-side: a matriz remete a MyIP (também via API externa) e ao IT. Sem alternativa offline.
- Decisão do Owner: pendente.

### G17. Downloaders e proxies (it-tools), 3 itens
- Itens: Docker Image Downloader (backend sharevb/docker-image-download-server, default localhost:3000), Multi link downloader (busca links do usuário; proxy opcional sharevb/cors-anywhere), Short Urls Expander (HEAD via proxy CORS `//cors.outils-libre.org`).
- Exige: backend de download de imagens Docker; proxy CORS.
- Licença: GPL-3.0 (it-tools). Licença do cors-anywhere e do backend não levantada.
- Risco e custo: proxy aberto pode ser usado para abusar do servidor. O proxy de terceiros vê as URLs. Docker Image Downloader baixa imagens no servidor (armazenamento e banda não levantados).
- Alternativa client-side: a matriz diz que o Multi link downloader depende de proxy. Sem alternativa levantada.
- Decisão do Owner: pendente.

### G18. Chamadas a URL informada pelo usuário (it-tools), 3 itens
- Itens: API Tester (fetch da URL digitada), Websocket tester (conexão à URL digitada), Font Compare (CSS ou URL digitada).
- Exige: só internet. O navegador chama a URL que o usuário digitar.
- Licença: GPL-3.0.
- Risco e custo: a URL e os dados enviados vão ao destino escolhido pelo usuário, sujeitos a CORS. Sem custo de servidor.
- Alternativa client-side: já funciona no navegador. A matriz classifica como estudo por ser chamada de rede externa.
- Decisão do Owner: pendente.

### G19. Catálogos e iframes de terceiros (it-tools), 6 itens
- Itens: Currency Converter (cdn.jsdelivr.net, @fawazahmed0/currency-api), json-viewer e yaml-viewer (schemastore.org), GitIgnore Generator (api.github.com e raw.githubusercontent.com), Explain Shell Command (iframe de explainshell.com), Online Dictionary (iframe de wiktionary).
- Exige: só internet. Dependência de sites de terceiros.
- Licença: GPL-3.0.
- Risco e custo: nos iframes, o comando (Explain Shell) vai na query string para o site externo. Sem custo de servidor. Disponibilidade depende de terceiros.
- Alternativa client-side: a matriz não cita. JSON e YAML já cobertos no IT.
- Decisão do Owner: pendente.

### G20. BentoPDF: carimbo de tempo e editar texto, 2 itens
- Itens: Timestamp PDF (carimbo RFC 3161 em TSA externa, FreeTSA e outras, pelo proxy `bentopdf-cors-proxy.bentopdf.workers.dev`) e Edit PDF Text (motor de edição não confirmado).
- Exige: acesso a uma TSA externa. Para o Edit PDF Text, não é possível dizer o que exige.
- Licença: AGPL-3.0.
- Risco e custo: o hash do documento vai a uma TSA e ao proxy da BentoPDF. Custo de TSA não levantado.
- Alternativa client-side: a matriz deixa Edit PDF Text como "verificar" (fora da importação até testar). Carimbo: sem alternativa levantada.
- Decisão do Owner: pendente.

## Pontos de atenção

- **Assinatura digital do BentoPDF.** O item Digital Signature está como browser, mas usa uma TSA opcional por proxy externo (inventário, linha 134). Não entra nos 2 itens de G20. Vale decidir se ele fica como está.
- **Porta 3000 duplicada.** HTML to PDF (G12) e Docker Image Downloader (G17) usam localhost:3000 por padrão.
- **it-tools.** Os 24 itens já estão na base e a matriz manda mantê-los desligados até a decisão.
- **AGPL.** SnapOtter, ConvertX, MyIP e BentoPDF são AGPL-3.0. A matriz observa que o uso em rede obriga a oferecer o código. O `packages/enterprise` do SnapOtter não deve ser usado.
- **CyberChef.** Os 2 itens de rede (HTTP request e DNS over HTTPS) também estão em "estudo" na matriz, mas ficam fora dos 257 deste doc.

## Divergências de contagem

- **SnapOtter.** A matriz soma 169 nos grupos e diz que a diferença de 3 não foi explicada. O inventário soma 172 por motor. A conta fecha assim: o grupo "JS no servidor + Playwright" da matriz tem 18, mas o inventário lista 20 itens (incluindo o Playwright, que aqui vai para G12, sobrando 19 em G11). Além disso, `pdf-to-image` (mupdf) não estava em nenhum grupo da matriz. Logo: 169 + 2 (JS) + 1 (mupdf) = 172.
- **IA de imagem.** A matriz agrupa 22. Aqui OCR, transcrição e legendas (4) estão em G3, e a IA de imagem fica com 18.
- **ConvertX.** Os 22 itens estão distribuídos em G4, G7, G8, G9 e G10.

## Não levantado

- GPU, RAM e tempo de processamento por ferramenta.
- Tamanho das imagens Docker, do TeX Live e dos modelos de IA.
- Custos em moeda de hospedagem, TSA, APIs e Cloudflare.
- Licenças dos binários: ffmpeg, LibreOffice, Calibre, Pandoc, qpdf, pdfcpu, Ghostscript, ImageMagick, GraphicsMagick, libvips, Inkscape e outros.
- Stack e licença dos backends do it-tools: network-utils-ws, ws-tcp-udp-bridge, puppeteer-htmltopdf, docker-image-download-server, cors-anywhere.
- Dependências do sidecar `doc_*.py` do SnapOtter.
- Limites de tamanho de upload por ferramenta.
- Alternativa client-side para HTML para PDF e para os testes de rede do MyIP que chamam terceiros.
