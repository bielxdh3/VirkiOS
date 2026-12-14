<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/virki-os-escuro.svg" />
  <img src="docs/readme/virki-os-claro.svg" alt="Virki OS" width="330" />
</picture>

### Your everyday tools, all in one place.

[![Português (Brasil)](https://img.shields.io/badge/Idioma-Portugu%C3%AAs%20(BR)-2563EB?style=flat)](./README-PT-BR.md)

[![Tools](https://img.shields.io/badge/tools-600%2B-4FA8FF)](docs/matriz-capacidades.md)
[![Privacy](https://img.shields.io/badge/files-stay%20on%20your%20device-7C5CFF)](#how-it-works)
[![Vue](https://img.shields.io/badge/Vue-3-42B883)](#under-the-hood)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED)](#run-it)
[![License](https://img.shields.io/badge/license-GPL--3.0-green)](app/LICENSE)

[Tools](#whats-inside) · [How it works](#how-it-works) · [Run it](#run-it) · [Credits](#credits)

<br />

<img src="docs/readme/portal.jpg" alt="Virki OS PDF compression screen" width="100%" />

</div>

<br />

## What's inside

<table>
<tr>
<td width="33%" valign="top">

**PDF**<br />
<sub>merge · compress · split · sign · OCR</sub>

</td>
<td width="33%" valign="top">

**Image**<br />
<sub>resize · convert · crop</sub>

</td>
<td width="33%" valign="top">

**Video and audio**<br />
<sub>trim · convert · extract audio</sub>

</td>
</tr>
<tr>
<td valign="top">

**Text and data**<br />
<sub>JSON · YAML · CSV · Base64 · regex · diff</sub>

</td>
<td valign="top">

**Crypto and network**<br />
<sub>hashes · tokens · IP · subnets</sub>

</td>
<td valign="top">

**Local AI**<br />
<sub>audio transcription, no cloud</sub>

</td>
</tr>
</table>

<sub>Full list in the [capability matrix](docs/matriz-capacidades.md) (Portuguese).</sub>

## How it works

```text
┌────────────┐      ┌──────────────────────┐      ┌────────────┐
│    drop    │ ───> │  process             │ ───> │  download  │
│  your file │      │  in your browser     │      │ the result │
└────────────┘      └──────────────────────┘      └────────────┘
                     nothing goes to the cloud
```

> [!NOTE]
> Heavy engines (Ghostscript, ffmpeg, whisper) download once and stay in the browser cache.

## Under the hood

```text
           ┌─────────────────────────────────────────────────┐
           │  Virki OS portal                                │
           │  menu · search · native screens                 │
           └────┬────────────┬────────────┬────────────┬─────┘
                │            │            │            │
           ┌────▼─────┐ ┌────▼─────┐ ┌────▼─────┐ ┌────▼─────┐
           │ BentoPDF │ │OmniTools │ │CyberChef │ │ whisper  │
           │   PDF    │ │  media   │ │ recipes  │ │  audio   │
           └──────────┘ └──────────┘ └──────────┘ └──────────┘
                      same origin · a single port
```

## Run it

```bash
git clone https://github.com/bielxdh3/VirkiOS.git
cd VirkiOS
docker compose up -d --build
```

Open **http://127.0.0.1:8473**.

> [!TIP]
> Another port: `VIRKI_PORT=9000 docker compose up -d --build`

## Production

Deploy the published container images by digest with the production Compose configuration. Set each service's required `VIRKI_<SERVICE>_DIGEST` value and any runtime settings in the environment file; keep secrets out of version control.

To update, deploy the digest set for a release. To roll back, restore the previous known-good digest set and redeploy. See the [production operations guide](docs/operacao.md) for required variables and the update and rollback procedure.

## Credits

Built on well-established open source projects, each with its license preserved.

| Project | Role | License |
|:--|:--|:--|
| [it-tools](https://github.com/sharevb/it-tools) | base and catalog | ![GPL-3.0](https://img.shields.io/badge/GPL--3.0-blue) |
| [BentoPDF](https://github.com/alam00000/bentopdf) | PDF | ![AGPL-3.0](https://img.shields.io/badge/AGPL--3.0-blue) |
| [OmniTools](https://github.com/iib0011/omni-tools) | image, video and audio | ![MIT](https://img.shields.io/badge/MIT-green) |
| [CyberChef](https://github.com/gchq/CyberChef) | data recipes | ![Apache-2.0](https://img.shields.io/badge/Apache--2.0-green) |
| [MyIP](https://github.com/jason5ng32/MyIP) | network and IP | ![AGPL-3.0](https://img.shields.io/badge/AGPL--3.0-blue) |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | local transcription | ![MIT](https://img.shields.io/badge/MIT-green) |

<br />

<div align="center">
<sub><a href="https://github.com/bielxdh3">bielxdh3</a> · util.biel.dev.br</sub>
</div>
