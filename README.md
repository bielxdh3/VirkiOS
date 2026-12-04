# Virki OS

Portal de utilitários self-hosted em **util.biel.dev.br**: PDF, imagem, vídeo, áudio, texto, dados, rede e mais, tudo num só lugar e rodando no seu navegador sempre que possível. Seus arquivos não saem do seu dispositivo.

Construído a partir de projetos open source consagrados, com origem fixada e licenças preservadas:

- [sharevb/it-tools](https://github.com/sharevb/it-tools) — base e catálogo
- [BentoPDF](https://github.com/alam00000/bentopdf) — PDF
- [OmniTools](https://github.com/iib0011/omni-tools) — imagem, vídeo e áudio
- [CyberChef](https://github.com/gchq/CyberChef) — receitas de transformação de dados
- [MyIP](https://github.com/jason5ng32/MyIP) — rede e IP
- [whisper.cpp](https://github.com/ggml-org/whisper.cpp) — transcrição de áudio local

Veja a [matriz de capacidades](docs/matriz-capacidades.md).

## Rodar localmente

```bash
docker compose up -d
```

Abra http://127.0.0.1:8473 (para outra porta: `VIRKI_PORT=9000 docker compose up -d --build`).
