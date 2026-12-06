<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/virki-os-escuro.svg" />
  <img src="docs/readme/virki-os-claro.svg" alt="Virki OS" width="330" />
</picture>

### Todas as suas ferramentas do dia a dia, num lugar só.

**PDF · Imagem · Vídeo · Áudio · Texto · Dados · Rede**

[![Status](https://img.shields.io/badge/status-desenvolvimento%20ativo-orange)](#estado-do-projeto)
[![Ferramentas](https://img.shields.io/badge/ferramentas-600%2B-4FA8FF)](docs/matriz-capacidades.md)
[![Privacidade](https://img.shields.io/badge/arquivos-ficam%20no%20seu%20dispositivo-blueviolet)](#privacidade-primeiro)
[![Vue](https://img.shields.io/badge/Vue-3-42B883)](#como-%C3%A9-feito)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED)](#rodar-localmente)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-GPL--3.0-green)](app/LICENSE)

Um portal de utilitários self-hosted em **util.biel.dev.br**. Comprimir um PDF, cortar um vídeo, transcrever um áudio, formatar um JSON ou descobrir seu IP: tudo na mesma casa, com a mesma cara, rodando no seu navegador sempre que possível.

[Matriz de capacidades](docs/matriz-capacidades.md) · [Rodar localmente](#rodar-localmente) · [Origem e licenças](#origem-e-licenças)

</div>

> [!IMPORTANT]
> O Virki OS está em **desenvolvimento ativo**. As ferramentas novas estão ganhando telas próprias aos poucos; enquanto isso, parte delas ainda abre com a interface do projeto de origem.

## Por que o Virki OS

<table>
<tr>
<td width="50%" valign="top">

### 🔒 Privacidade primeiro
Sempre que dá, o trabalho acontece **no seu navegador**, com WebAssembly. O arquivo não sobe para servidor nenhum: você solta, processa e baixa.

</td>
<td width="50%" valign="top">

### 🧰 Tudo num só lugar
Centenas de ferramentas de PDF, mídia, texto, dados, cripto e rede, com busca única e o mesmo menu. Chega de abrir dez sites diferentes.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🧩 Feito de projetos consagrados
Em vez de reinventar, o portal reúne projetos open source maduros, com **versão fixada** e licença preservada em cada um.

</td>
<td width="50%" valign="top">

### ✨ Uma cara só
Telas próprias com o mesmo visual em todas as ferramentas: soltar arquivos, ver o resultado, desfazer e baixar, do mesmo jeito em qualquer lugar.

</td>
</tr>
</table>

## O que tem dentro

| | Família | Destaques | Vem de |
|:-:|:--|:--|:--|
| 📄 | **PDF** | juntar, comprimir, dividir, girar, assinar, OCR, converter de e para PDF | BentoPDF · it-tools |
| 🖼️ | **Imagem** | redimensionar, converter, recortar, comprimir | OmniTools · it-tools |
| 🎬 | **Vídeo e áudio** | cortar, converter, extrair áudio (ffmpeg.wasm) | OmniTools |
| 🎙️ | **Transcrição** | áudio para texto, local, sem nuvem | whisper.cpp |
| 🔤 | **Texto e dados** | JSON, YAML, CSV, Base64, hashes, regex, diff | it-tools · CyberChef |
| 🧪 | **Receitas de dados** | encadear centenas de operações de transformação | CyberChef |
| 🌐 | **Rede** | IP, máscaras, conversões | MyIP · it-tools |

A lista completa, com onde cada ferramenta roda, está na [matriz de capacidades](docs/matriz-capacidades.md).

## Como é feito

```text
               ┌──────────────────────────────────────┐
               │  Navegador                           │
               │  o arquivo é processado aqui         │
               │  WebAssembly · Web Workers           │
               └──────────────────┬───────────────────┘
                                  │  só páginas e motores,
                                  │  nunca os seus arquivos
               ┌──────────────────▼───────────────────┐
               │  Portal Virki OS (nginx)             │
               │  Vue 3 · menu · busca · telas        │
               │  127.0.0.1:8473                      │
               └───┬─────────┬──────────┬───────────┬─┘
                   │         │          │           │
            ┌──────▼───┐ ┌───▼──────┐ ┌─▼────────┐ ┌▼─────────┐
            │/bentopdf/│ │/omnitools│ │/cyberchef│ │/whisper/ │
            │ PDF      │ │ mídia    │ │ receitas │ │ áudio    │
            └──────────┘ └──────────┘ └──────────┘ └──────────┘
                  mesma origem · rede interna · sem porta própria
```

Cada projeto de origem vira um container próprio, sem porta publicada; o portal entrega tudo pela mesma origem. Os motores pesados (Ghostscript, qpdf, ffmpeg, whisper) são baixados uma vez e ficam no cache do navegador.

## Rodar localmente

Requisitos: Docker com Docker Compose.

```bash
git clone https://github.com/bielxdh3/VirkiOS.git
cd VirkiOS
docker compose up -d --build
```

Abra **http://127.0.0.1:8473**. Para usar outra porta:

```bash
VIRKI_PORT=9000 docker compose up -d --build
```

> [!TIP]
> O primeiro build demora porque compila os projetos de origem a partir do código-fonte. Os seguintes usam o cache do Docker.

## Estado do projeto

- [x] portal base com o catálogo do it-tools
- [x] BentoPDF, OmniTools, CyberChef e whisper.cpp integrados na mesma origem
- [x] menu e busca únicos para todas as fontes
- [x] matriz de capacidades com a decisão de cada ferramenta
- [ ] telas próprias do Virki em todas as ferramentas

## Origem e licenças

O Virki OS é construído sobre estes projetos, cada um fixado num commit conhecido e com a licença original preservada:

| Projeto | Papel | Licença |
|:--|:--|:--|
| [sharevb/it-tools](https://github.com/sharevb/it-tools) | base e catálogo | ![GPL-3.0](https://img.shields.io/badge/GPL--3.0-blue) |
| [BentoPDF](https://github.com/alam00000/bentopdf) | PDF | ![AGPL-3.0](https://img.shields.io/badge/AGPL--3.0-blue) |
| [OmniTools](https://github.com/iib0011/omni-tools) | imagem, vídeo e áudio | ![MIT](https://img.shields.io/badge/MIT-green) |
| [CyberChef](https://github.com/gchq/CyberChef) | receitas de transformação | ![Apache-2.0](https://img.shields.io/badge/Apache--2.0-green) |
| [MyIP](https://github.com/jason5ng32/MyIP) | rede e IP | ![AGPL-3.0](https://img.shields.io/badge/AGPL--3.0-blue) |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | transcrição local | ![MIT](https://img.shields.io/badge/MIT-green) |

<div align="center">

<sub>Feito com carinho por <a href="https://github.com/bielxdh3">bielxdh3</a> · util.biel.dev.br</sub>

</div>
