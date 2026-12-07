<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/virki-os-escuro.svg" />
  <img src="docs/readme/virki-os-claro.svg" alt="Virki OS" width="330" />
</picture>

### Suas ferramentas do dia a dia, num lugar só.

[![English](https://img.shields.io/badge/Idioma-English-2563EB?style=flat)](./README.md)

[![Ferramentas](https://img.shields.io/badge/ferramentas-600%2B-4FA8FF)](docs/matriz-capacidades.md)
[![Privacidade](https://img.shields.io/badge/arquivos-ficam%20no%20seu%20dispositivo-7C5CFF)](#como-funciona)
[![Vue](https://img.shields.io/badge/Vue-3-42B883)](#por-dentro)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED)](#rodar)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-GPL--3.0-green)](app/LICENSE)

[Ferramentas](#o-que-tem-dentro) · [Como funciona](#como-funciona) · [Rodar](#rodar) · [Origem](#origem)

<br />

<img src="docs/readme/portal.jpg" alt="Tela de comprimir PDF do Virki OS" width="100%" />

</div>

<br />

## O que tem dentro

<table>
<tr>
<td width="33%" valign="top">

**PDF**<br />
<sub>juntar · comprimir · dividir · assinar · OCR</sub>

</td>
<td width="33%" valign="top">

**Imagem**<br />
<sub>redimensionar · converter · recortar</sub>

</td>
<td width="33%" valign="top">

**Vídeo e áudio**<br />
<sub>cortar · converter · extrair áudio</sub>

</td>
</tr>
<tr>
<td valign="top">

**Texto e dados**<br />
<sub>JSON · YAML · CSV · Base64 · regex · diff</sub>

</td>
<td valign="top">

**Cripto e rede**<br />
<sub>hashes · tokens · IP · máscaras</sub>

</td>
<td valign="top">

**IA local**<br />
<sub>transcrição de áudio, sem nuvem</sub>

</td>
</tr>
</table>

<sub>Lista completa na [matriz de capacidades](docs/matriz-capacidades.md).</sub>

## Como funciona

```text
┌────────────┐      ┌──────────────────────┐      ┌────────────┐
│   soltar   │ ───> │  processar           │ ───> │   baixar   │
│  arquivo   │      │  no seu navegador    │      │ resultado  │
└────────────┘      └──────────────────────┘      └────────────┘
                       nada sobe para a nuvem
```

> [!NOTE]
> Os motores pesados (Ghostscript, ffmpeg, whisper) baixam uma vez e ficam no cache do navegador.

## Por dentro

```text
           ┌─────────────────────────────────────────────────┐
           │  Portal Virki OS                                │
           │  menu · busca · telas próprias                  │
           └────┬────────────┬────────────┬────────────┬─────┘
                │            │            │            │
           ┌────▼─────┐ ┌────▼─────┐ ┌────▼─────┐ ┌────▼─────┐
           │ BentoPDF │ │OmniTools │ │CyberChef │ │ whisper  │
           │   PDF    │ │  mídia   │ │ receitas │ │  áudio   │
           └──────────┘ └──────────┘ └──────────┘ └──────────┘
                       mesma origem · uma porta só
```

## Rodar

```bash
git clone https://github.com/bielxdh3/VirkiOS.git
cd VirkiOS
docker compose up -d --build
```

Abra **http://127.0.0.1:8473**.

> [!TIP]
> Outra porta: `VIRKI_PORT=9000 docker compose up -d --build`

## Origem

Feito sobre projetos open source consagrados, cada um com a licença preservada.

| Projeto | Papel | Licença |
|:--|:--|:--|
| [it-tools](https://github.com/sharevb/it-tools) | base e catálogo | ![GPL-3.0](https://img.shields.io/badge/GPL--3.0-blue) |
| [BentoPDF](https://github.com/alam00000/bentopdf) | PDF | ![AGPL-3.0](https://img.shields.io/badge/AGPL--3.0-blue) |
| [OmniTools](https://github.com/iib0011/omni-tools) | imagem, vídeo e áudio | ![MIT](https://img.shields.io/badge/MIT-green) |
| [CyberChef](https://github.com/gchq/CyberChef) | receitas de dados | ![Apache-2.0](https://img.shields.io/badge/Apache--2.0-green) |
| [MyIP](https://github.com/jason5ng32/MyIP) | rede e IP | ![AGPL-3.0](https://img.shields.io/badge/AGPL--3.0-blue) |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | transcrição local | ![MIT](https://img.shields.io/badge/MIT-green) |

<br />

<div align="center">
<sub><a href="https://github.com/bielxdh3">bielxdh3</a> · util.biel.dev.br</sub>
</div>
