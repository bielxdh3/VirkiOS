# Virki OS

Portal self-hosted de utilitários para reunir ferramentas de documentos, mídia, texto, dados e rede em um só lugar. O projeto é destinado a util.biel.dev.br.

O Virki OS é um projeto separado do Virki, responsável por identidade e SSO.

## Ferramentas

- PDF: unir, dividir, comprimir, girar, assinar, aplicar OCR e converter documentos. Integrações: BentoPDF e it-tools.
- Imagens: redimensionar, recortar, converter, comprimir e editar imagens. Integrações: it-tools e OmniTools.
- Vídeo e áudio: cortar, juntar, redimensionar, converter e extrair áudio. Integração: OmniTools.
- Transcrição: transcrever arquivos de áudio no navegador com whisper.cpp e WebAssembly.
- Texto e dados: trabalhar com JSON, YAML, CSV, Base64, hashes, expressões regulares e diferenças entre textos. Integrações: it-tools e CyberChef.
- Rede: consultar informações do navegador e do dispositivo, trabalhar com endereços IP e usar ferramentas de rede disponíveis no catálogo.

A lista completa de capacidades, fontes e formas de execução está em docs/matriz-capacidades.md.

## Privacidade e processamento

O Virki OS prioriza o processamento no navegador quando a ferramenta oferece esse modo. Algumas funções usam APIs externas ou serviços de servidor. Portanto, nem todas as operações são offline ou exclusivamente locais.

Consulte docs/matriz-capacidades.md para verificar onde cada ferramenta processa os dados e quais dependências utiliza antes de trabalhar com informações sensíveis.

## Arquitetura

O portal utiliza Vue 3 e Nginx. As aplicações integradas são mantidas em componentes separados e disponibilizadas pelo portal.

Parte das ferramentas ainda utiliza a interface original dos projetos de origem. As interfaces próprias do Virki OS estão em desenvolvimento.

## Executar localmente

Requisitos: Docker Engine e Docker Compose.

Clone o repositório e inicie os serviços:

```bash
git clone https://github.com/bielxdh3/VirkiOS.git
cd VirkiOS
docker compose up -d --build
```

Acesse:

http://127.0.0.1:8473

Para usar outra porta:

```bash
VIRKI_PORT=9000 docker compose up -d --build
```

Para parar os serviços:

```bash
docker compose down
```

## Documentação

- docs/matriz-capacidades.md: catálogo de ferramentas, modelo de execução e dependências.
- apps/README.md: orientações para integrar e manter aplicações complementares.

## Projetos de origem e licenças

O Virki OS integra projetos independentes. Cada projeto mantém sua própria licença e seus avisos de direitos autorais.

- it-tools: https://github.com/sharevb/it-tools — GPL-3.0.
- BentoPDF: https://github.com/alam00000/bentopdf — AGPL-3.0.
- OmniTools: https://github.com/iib0011/omni-tools — MIT.
- CyberChef: https://github.com/gchq/CyberChef — Apache-2.0.
- MyIP: https://github.com/jason5ng32/MyIP — AGPL-3.0.
- whisper.cpp: https://github.com/ggml-org/whisper.cpp — MIT.

Consulte os arquivos de licença de cada componente para os termos completos.
