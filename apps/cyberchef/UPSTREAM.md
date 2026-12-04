# CyberChef (sub-app em /cyberchef/)

- Repositorio: https://github.com/gchq/CyberChef
- Commit fixado: `32d7d4e3257205120125203034b3b5213cfb0d07` (ARG `CYBERCHEF_SHA` do Dockerfile), branch `master`
- Versao no `package.json` do SHA: 11.6.0 (o SHA e posterior a tag `v11.6.0`, que aponta para outro commit; por isso nao ha zip de release equivalente e o build e feito do fonte)
- Licenca: Apache-2.0 (o codigo nao e copiado para este repo; o Dockerfile o busca no SHA, sem modificacoes)
- Build: `npm ci --ignore-scripts`, `npm run postinstall`, `npm run build` (`npx grunt prod`) no node 24 (`engines` do upstream: `>=24 <27`); a saida `build/prod` vai para `/cyberchef/` do nginx-unprivileged
- Caminhos relativos (`publicPath: ""`): o app so funciona com barra final (`/cyberchef/`); `/cyberchef` redireciona no nginx do portal
- Menu: `app/src/external-tools/cyberchef.json` (um card, sem `replaces`)
- Limitacao conhecida: o ShowOnMap (Leaflet) carrega tiles/JS do unpkg.com em runtime; nao foi alterado, so registrado
