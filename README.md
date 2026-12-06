# VirkiOS

Portal de ferramentas para produtividade, desenvolvimento e processamento de arquivos, reunido em uma única interface e mantido pelo próprio projeto.

Acesse: https://util.biel.dev.br

VirkiOS é o repositório responsável pelo portal de utilitários. Ele é independente do projeto Virki: o VirkiOS reúne e integra as ferramentas; o Virki permanece responsável pelo núcleo de identidade e SSO.

## Visão geral

O portal utiliza como base o fork sharevb/it-tools e reúne aplicações complementares em uma experiência única.

- **IT Tools:** utilitários para texto, dados, desenvolvimento, conversão, codificação, criptografia, datas e rede.
- **BentoPDF:** ferramentas para juntar, dividir, comprimir, organizar, converter, editar e assinar documentos PDF.
- **OmniTools:** utilitários para imagens, áudio, vídeo, texto, listas, dados e conversões.
- **CyberChef:** operações de análise e transformação de dados que podem ser encadeadas em receitas.
- **whisper.cpp:** transcrição de áudio executada no navegador com WebAssembly.

A navegação e a busca do portal reúnem as ferramentas integradas, mesmo quando cada aplicação mantém seu próprio processo de build.

## Arquitetura em uma visão

```text
                         ┌─────────────────────────────┐
                         │          Navegador          │
                         │ busca · catálogo · uso      │
                         └──────────────┬──────────────┘
                                        │ HTTP(S)
                                        ▼
                         ┌─────────────────────────────┐
                         │        Portal VirkiOS       │
                         │ Nginx · Vue 3 · TypeScript  │
                         │ IT Tools · catálogo · busca │
                         │ 127.0.0.1:8473 (padrão)     │
                         └──────────────┬──────────────┘
                                        │
                               mesma origem
                                        │
          ┌─────────────────┬───────────┼───────────┬─────────────────┐
          │                 │           │           │                 │
          ▼                 ▼           ▼           ▼
 ┌────────────────┐ ┌────────────────┐ ┌────────────────┐ ┌────────────────┐
 │ /pdf/          │ │ /omni/         │ │ /cyberchef/    │ │ /whisper/      │
 │ BentoPDF       │ │ OmniTools      │ │ CyberChef      │ │ whisper.cpp    │
 └───────┬────────┘ └───────┬────────┘ └───────┬────────┘ └───────┬────────┘
         │                  │                  │                  │
         ▼                  ▼                  ▼                  ▼
 ┌────────────────┐ ┌────────────────┐ ┌────────────────┐ ┌────────────────┐
 │ virki-bentopdf │ │ virki-omnitools│ │ virki-cyberchef│ │ virki-whisper  │
 │ Docker interno │ │ Docker interno │ │ Docker interno │ │ Docker interno │
 └────────────────┘ └────────────────┘ └────────────────┘ └────────────────┘

              Só o portal publica uma porta no host.
              As sub-apps ficam na rede interna do Docker.
```

O portal principal fica em `app/` e utiliza Vue 3, TypeScript e Vite. As aplicações complementares ficam em `apps/` e são construídas em containers separados pelo Docker Compose.

O Nginx do portal encaminha as aplicações complementares por caminhos da mesma origem:

- `/pdf/` — BentoPDF.
- `/omni/` — OmniTools.
- `/cyberchef/` — CyberChef.
- `/whisper/` — whisper.cpp.

Apenas o portal publica uma porta no host. As aplicações complementares permanecem na rede interna do Docker Compose e são acessadas pelo proxy do portal.

As fontes externas são fixadas em commits específicos nos respectivos arquivos `UPSTREAM.md`. Isso permite identificar a origem e a versão usada em cada build.

## Privacidade e processamento

O projeto prioriza ferramentas que processam os arquivos diretamente no navegador, incluindo recursos baseados em WebAssembly. Essa característica não se aplica automaticamente a todas as ferramentas.

Algumas operações podem depender de APIs, serviços externos, recursos carregados pela rede ou processamento em servidor. Antes de usar uma ferramenta com dados sensíveis, consulte a [matriz de capacidades](docs/matriz-capacidades.md), que registra o modo de execução e as limitações conhecidas.

Não considere o portal inteiramente offline nem presuma que todos os dados permanecem no dispositivo em qualquer operação.

## Executar localmente

Requisitos:

- Git.
- Docker Engine.
- Docker Compose.
- Conexão com a internet para baixar as fontes e dependências durante o primeiro build.

Clone o repositório e inicie os serviços:

```bash
git clone https://github.com/bielxdh3/VirkiOS.git
cd VirkiOS
docker compose up -d --build
```

Abra `http://127.0.0.1:8473` no navegador.

A porta padrão pode ser alterada pela variável `VIRKI_PORT`:

```bash
VIRKI_PORT=9000 docker compose up -d --build
```

No PowerShell:

```powershell
$env:VIRKI_PORT = "9000"
docker compose up -d --build
```

Para acompanhar os serviços ou encerrá-los:

```bash
docker compose logs -f
docker compose down
```

O primeiro build pode demorar porque as aplicações complementares são obtidas nos commits fixados e compiladas separadamente.

## Desenvolvimento do portal principal

O frontend em `app/` utiliza Node.js 24 e pnpm 12.6.0.

```bash
cd app
pnpm install
pnpm dev
```

Esse comando inicia o frontend principal em modo de desenvolvimento. Para executar o conjunto completo, incluindo as aplicações complementares, utilize o Docker Compose na raiz do repositório.

Comandos disponíveis para validar o frontend:

```bash
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:e2e
```

## Documentação

- [Matriz de capacidades](docs/matriz-capacidades.md): ferramentas integradas, modo de execução e limitações conhecidas.
- [Comparação de ferramentas PDF](docs/pdf-it-tools-vs-bentopdf.md): decisões sobre a integração de recursos de PDF.
- [Recursos WebAssembly e CDN](docs/wasm-cdn.md): dependências e carregamento de recursos WASM.
- [Integração de aplicações](apps/README.md): como adicionar uma aplicação complementar ao portal.
- [Origem do IT Tools](app/UPSTREAM.md): fork utilizado, commit de origem e licença.
- [Origem do BentoPDF](apps/bentopdf/UPSTREAM.md).
- [Origem do CyberChef](apps/cyberchef/UPSTREAM.md).
- [Origem do OmniTools](apps/omnitools/UPSTREAM.md).
- [Origem do whisper.cpp](apps/whisper/UPSTREAM.md).

## Licenças e atribuições

O repositório reúne componentes com licenças diferentes. Cada componente mantém seus próprios termos, avisos de autoria e atribuições.

- IT Tools, baseado no fork `sharevb/it-tools`: GPL-3.0.
- BentoPDF: AGPL-3.0.
- CyberChef: Apache-2.0.
- OmniTools: MIT.
- whisper.cpp: MIT.

Consulte o arquivo `app/LICENSE` e os registros `UPSTREAM.md` de cada componente antes de redistribuir ou modificar suas partes. Eles identificam as licenças e as origens aplicáveis. A licença de um componente não substitui a dos demais.

## Estado do projeto

O VirkiOS está em desenvolvimento contínuo. A matriz de capacidades documenta o que está integrado, onde cada ferramenta é executada e quais recursos ainda dependem de avaliação. Funcionalidades em estudo não devem ser consideradas disponíveis até que sejam implementadas e verificadas.
