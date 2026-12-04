# Sub-apps

Aplicacoes inteiras servidas na mesma origem do portal, em `/<prefixo>/`. Para adicionar uma:

1. `apps/<nome>/`: `Dockerfile` (porta 8080, sem copiar o fonte; busca no SHA fixado), `UPSTREAM.md` e `nginx.conf` com os `location` do prefixo (modelo: `apps/bentopdf/`).
2. `docker-compose.yml`: um bloco de servico (`build: ./apps/<nome>`, sem porta) e o nome em `depends_on` do `virki-os`.
3. `app/src/external-tools/<nome>.json`: `{ "prefix", "tools": [{ name, description, path, keywords, category, replaces? }] }`. Cada entrada vira um card no menu; `replaces` esconde uma ferramenta nativa do it-tools.

O nginx do portal inclui `apps/*/nginx.conf` e o service worker ignora os prefixos listados nos JSONs; nada disso precisa de edicao.
