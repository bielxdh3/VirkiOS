# VirkiOS

Portal self-hosted de ferramentas para produtividade, desenvolvimento e arquivos.

https://util.biel.dev.br

VirkiOS é o portal de utilitários, independente do projeto Virki, que mantém o núcleo de identidade e SSO.

## Arquitetura

```text
                 Navegador
                     |
                     v
          Portal VirkiOS (Nginx + IT Tools)
                     |
          +----------+----------+----------+
          |          |          |          |
          v          v          v          v
        /pdf/      /omni/   /cyberchef/  /whisper/
          |          |          |          |
          v          v          v          v
       BentoPDF  OmniTools  CyberChef  whisper.cpp
```

O portal publica a porta `127.0.0.1:8473` por padrão. As aplicações complementares ficam na rede interna do Docker e são acessadas pelo proxy do portal.

## Ferramentas

- **IT Tools:** utilitários de texto, desenvolvimento, dados e rede.
- **BentoPDF:** edição e conversão de PDF.
- **OmniTools:** ferramentas para imagens, áudio, vídeo e texto.
- **CyberChef:** análise e transformação de dados.
- **whisper.cpp:** transcrição de áudio no navegador.

## Executar

Requisitos: Git, Docker Engine e Docker Compose.

```bash
git clone https://github.com/bielxdh3/VirkiOS.git
cd VirkiOS
docker compose up -d --build
```

Acesse `http://127.0.0.1:8473`. Para usar outra porta, defina `VIRKI_PORT` antes de iniciar o Compose.

Para encerrar:

```bash
docker compose down
```

## Privacidade

Nem todas as operações são locais. Algumas ferramentas dependem de APIs, recursos externos ou processamento em servidor. Consulte a [matriz de capacidades](docs/matriz-capacidades.md) antes de usar dados sensíveis.

## Documentação

- [Matriz de capacidades](docs/matriz-capacidades.md)
- [Integração de aplicações](apps/README.md)
- [Comparação de ferramentas PDF](docs/pdf-it-tools-vs-bentopdf.md)
- [Recursos WebAssembly e CDN](docs/wasm-cdn.md)
- [Origens e versões](app/UPSTREAM.md e `apps/*/UPSTREAM.md`)

## Licenças

Cada componente mantém sua licença original: IT Tools (GPL-3.0), BentoPDF (AGPL-3.0), CyberChef (Apache-2.0), OmniTools (MIT) e whisper.cpp (MIT). Consulte os arquivos `UPSTREAM.md` antes de redistribuir ou modificar cada componente.
