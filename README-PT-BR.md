<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/virki-os-escuro.svg" />
  <img src="docs/readme/virki-os-claro.svg" alt="Virki OS" width="280" />
</picture>

<h1>Virki OS</h1>
<p><strong>Ferramentas do dia a dia, reunidas em um único portal self-hosted.</strong></p>
<p>PDF · Imagem · Vídeo e áudio · Dados · Ferramentas de desenvolvimento · Transcrição</p>
<p><strong>Português (Brasil)</strong> | <a href="README.md">English</a></p>
<p><a href="docs/matriz-capacidades.md">Mapa de capacidades</a> · <a href="https://github.com/bielxdh3/VirkiOS/issues">Issues</a> · <code>util.biel.dev.br</code></p>

[![Self-hosted](https://img.shields.io/badge/deployment-self--hosted-334155)](#executar-localmente)
[![Vue 3](https://img.shields.io/badge/Vue-3-42B883?logo=vue.js&logoColor=white)](#arquitetura)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](#executar-localmente)
[![Browser-first](https://img.shields.io/badge/processing-browser--first-2563EB)](#privacidade-e-processamento)

</div>

## Visão geral

O Virki OS é um portal independente de utilitários self-hosted, planejado para \`util.biel.dev.br\`. Ele reúne ferramentas open source para documentos, mídia, dados e desenvolvimento em um só lugar, com navegação e busca compartilhadas.

É um projeto separado do **Virki**, responsável por identidade e SSO.

> [!NOTE]
> O portal oferece uma estrutura comum de navegação, mas algumas integrações ainda mantêm a interface original dos projetos de origem. As telas próprias do Virki OS estão sendo introduzidas progressivamente.

## Ferramentas

| Área | O que você pode fazer | Principais integrações |
|:--|:--|:--|
| **PDF** | Unir, dividir, comprimir, girar, aplicar OCR, assinar, preencher formulários e converter formatos | BentoPDF, it-tools |
| **Imagem** | Redimensionar, recortar, converter, comprimir, editar e remover fundos | it-tools, OmniTools |
| **Vídeo e áudio** | Cortar, juntar, converter, extrair áudio e trabalhar com GIFs | OmniTools, ffmpeg.wasm |
| **Dados e desenvolvimento** | JSON, YAML, CSV, Base64, hashes, expressões regulares, diffs e utilitários de rede | it-tools, CyberChef |
| **Receitas** | Encadear transformações de dados em fluxos reutilizáveis | CyberChef |
| **Transcrição** | Transcrever áudio no navegador com WebAssembly | whisper.cpp |
| **Ferramentas adicionais** | Consultar miniaturas do YouTube, extrair quadros de vídeos locais e usar uma checklist de segurança do navegador | Ferramentas próprias do Virki OS e conteúdo derivado do MyIP |

## Privacidade e processamento

O Virki OS adota uma abordagem **browser-first**, mas isso não significa que todas as operações funcionem offline. As ferramentas client-side processam os dados no navegador, usando APIs nativas, WebAssembly e/ou Web Workers. Outras operações podem acessar serviços externos ou APIs.

O [mapa de capacidades](docs/matriz-capacidades.md) documenta onde cada recurso é executado e quais dependências utiliza. Consulte-o antes de processar dados sensíveis.

## Arquitetura

\`\`\`mermaid
flowchart TD
    browser["Navegador"]
    portal["Portal Virki OS<br/>Vue 3 + Nginx"]
    pdf["BentoPDF<br/>/pdf/"]
    cyberchef["CyberChef<br/>/cyberchef/"]
    omni["OmniTools<br/>/omni/"]
    whisper["whisper.cpp<br/>/whisper/"]
    wasm["WebAssembly / Web Workers<br/>quando suportados pela ferramenta"]

    browser --> portal
    portal -->|rotas na mesma origem| pdf
    portal -->|rotas na mesma origem| cyberchef
    portal -->|rotas na mesma origem| omni
    portal -->|rotas na mesma origem| whisper
    browser -.-> wasm
\`\`\`

As aplicações complementares rodam em containers separados e são servidas pelas rotas da mesma origem do portal. Por padrão, o Docker Compose publica apenas o portal em \`127.0.0.1:8473\`.

## Executar localmente

### Requisitos

- Docker Engine
- Plugin Docker Compose

### Iniciar o portal

\`\`\`bash
git clone https://github.com/bielxdh3/VirkiOS.git
cd VirkiOS
docker compose up -d --build
\`\`\`

Acesse **http://127.0.0.1:8473**.

Para usar outra porta:

\`\`\`bash
# Bash
VIRKI_PORT=9000 docker compose up -d --build

# PowerShell
$env:VIRKI_PORT = "9000"
docker compose up -d --build
\`\`\`

Para parar o portal:

\`\`\`bash
docker compose down
\`\`\`

## Documentação do projeto

- [Mapa de capacidades](docs/matriz-capacidades.md) — catálogo, modelo de execução e dependências.
- [Guia de integração de sub-apps](apps/README.md) — convenções para adicionar aplicações complementares.

## Créditos e licenças

O Virki OS integra projetos open source com licenças independentes. Cada componente mantém sua própria licença, direitos autorais e avisos aplicáveis; não se deve presumir que o portal inteiro tenha uma única licença.

| Projeto | Função | Licença |
|:--|:--|:--|
| [sharevb/it-tools](https://github.com/sharevb/it-tools) | Catálogo base | GPL-3.0 |
| [BentoPDF](https://github.com/alam00000/bentopdf) | Ferramentas de PDF | AGPL-3.0 |
| [OmniTools](https://github.com/iib0011/omni-tools) | Ferramentas de imagem, vídeo e áudio | MIT |
| [CyberChef](https://github.com/gchq/CyberChef) | Receitas de transformação de dados | Apache-2.0 |
| [MyIP](https://github.com/jason5ng32/MyIP) | Origem do conteúdo da checklist de segurança | AGPL-3.0 |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | Transcrição no navegador | MIT |

<div align="center">
  <sub>Virki OS · <a href="https://github.com/bielxdh3">bielxdh3</a></sub>
</div>
