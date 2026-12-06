<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/virki-os-escuro.svg" />
  <img src="docs/readme/virki-os-claro.svg" alt="Virki OS" width="280" />
</picture>

<h1>Virki OS</h1>
<p><strong>Everyday tools, brought together in one self-hosted workspace.</strong></p>
<p>PDF · Images · Video &amp; audio · Data · Developer tools · Transcription</p>
<p><a href="README-PT-BR.md">Português (Brasil)</a> | <strong>English</strong></p>
<p><a href="docs/matriz-capacidades.md">Capability map</a> · <a href="https://github.com/bielxdh3/VirkiOS/issues">Issue tracker</a> · <code>util.biel.dev.br</code></p>

[![Self-hosted](https://img.shields.io/badge/deployment-self--hosted-334155)](#quick-start)
[![Vue 3](https://img.shields.io/badge/Vue-3-42B883?logo=vue.js&logoColor=white)](#architecture)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](#quick-start)
[![Browser-first](https://img.shields.io/badge/processing-browser--first-2563EB)](#privacy-and-processing)

</div>

## Overview

Virki OS is a standalone, self-hosted utilities portal designed for \`util.biel.dev.br\`. It brings open-source tools for documents, media, data and developer workflows into one place, with shared navigation and search.

It is a separate project from **Virki**, which is responsible for identity and SSO.

> [!NOTE]
> The portal provides a shared shell and navigation. Some integrations still use their upstream interface; native Virki OS screens are being introduced progressively.

## Tool families

| Area | What you can do | Main integrations |
|:--|:--|:--|
| **PDF** | Merge, split, compress, rotate, OCR, signatures, forms and format conversion | BentoPDF, it-tools |
| **Images** | Resize, crop, convert, compress, edit and remove backgrounds | it-tools, OmniTools |
| **Video and audio** | Trim, merge, convert, extract audio and work with GIFs | OmniTools, ffmpeg.wasm |
| **Data and developer tools** | JSON, YAML, CSV, Base64, hashes, regular expressions, diffs and network utilities | it-tools, CyberChef |
| **Recipes** | Chain data transformations into reusable workflows | CyberChef |
| **Transcription** | Run audio transcription in the browser with WebAssembly | whisper.cpp |
| **Additional tools** | YouTube thumbnail lookup, local video-frame extraction and a browser security checklist | Virki OS tools, MyIP-derived checklist content |

## Privacy and processing

Virki OS follows a **browser-first** approach, not an unconditional offline guarantee. Client-side tools process data in the browser using native APIs, WebAssembly and/or Web Workers. Other operations may contact external services or APIs.

The [capability map](docs/matriz-capacidades.md) documents where each capability runs and its dependencies. Check it before processing sensitive data.

## Architecture

\`\`\`mermaid
flowchart TD
    browser["Browser"]
    portal["Virki OS portal<br/>Vue 3 + Nginx"]
    pdf["BentoPDF<br/>/pdf/"]
    cyberchef["CyberChef<br/>/cyberchef/"]
    omni["OmniTools<br/>/omni/"]
    whisper["whisper.cpp<br/>/whisper/"]
    wasm["WebAssembly / Web Workers<br/>when supported by the tool"]

    browser --> portal
    portal -->|same-origin routes| pdf
    portal -->|same-origin routes| cyberchef
    portal -->|same-origin routes| omni
    portal -->|same-origin routes| whisper
    browser -.-> wasm
\`\`\`

Companion apps run in separate containers and are served through the portal's same-origin routes. The Docker Compose setup publishes the portal only, on \`127.0.0.1:8473\` by default.

## Quick start

### Requirements

- Docker Engine
- Docker Compose plugin

### Start the portal

\`\`\`bash
git clone https://github.com/bielxdh3/VirkiOS.git
cd VirkiOS
docker compose up -d --build
\`\`\`

Open **http://127.0.0.1:8473**.

To use a different port:

\`\`\`bash
# Bash
VIRKI_PORT=9000 docker compose up -d --build

# PowerShell
$env:VIRKI_PORT = "9000"
docker compose up -d --build
\`\`\`

To stop the portal:

\`\`\`bash
docker compose down
\`\`\`

## Project documentation

- [Capability map](docs/matriz-capacidades.md) — tool inventory, execution model and dependencies.
- [Sub-app integration guide](apps/README.md) — conventions for maintainers adding companion apps.

## Credits and licenses

Virki OS integrates independently licensed upstream projects. Each component retains its own license, copyright and applicable notices; the combined portal must not be assumed to have a single license.

| Project | Role | License |
|:--|:--|:--|
| [sharevb/it-tools](https://github.com/sharevb/it-tools) | Base catalog | GPL-3.0 |
| [BentoPDF](https://github.com/alam00000/bentopdf) | PDF tools | AGPL-3.0 |
| [OmniTools](https://github.com/iib0011/omni-tools) | Image, video and audio tools | MIT |
| [CyberChef](https://github.com/gchq/CyberChef) | Data transformation recipes | Apache-2.0 |
| [MyIP](https://github.com/jason5ng32/MyIP) | Source of the security-checklist content | AGPL-3.0 |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | Browser-based transcription | MIT |

<div align="center">
  <sub>Virki OS · <a href="https://github.com/bielxdh3">bielxdh3</a></sub>
</div>
