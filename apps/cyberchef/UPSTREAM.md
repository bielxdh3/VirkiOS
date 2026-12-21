# CyberChef (sub-app em /cyberchef/)

- Repositorio: https://github.com/gchq/CyberChef
- Commit fixado: `32d7d4e3257205120125203034b3b5213cfb0d07` (ARG `CYBERCHEF_SHA` do Dockerfile), branch `master`
- Versao no `package.json` do SHA: 11.6.0 (o SHA e posterior a tag `v11.6.0`, que aponta para outro commit; por isso nao ha zip de release equivalente e o build e feito do fonte)
- Licenca: Apache-2.0 (o codigo nao e copiado para este repo; o Dockerfile o busca no SHA e aplica ajustes de build com `sed` e `patch.mjs` para integrar o chrome Virki). O texto da licenca do mesmo SHA e copiado para a imagem servida e fica em `/cyberchef/LICENSE.txt`; o upstream nao tem arquivo NOTICE
- Build: `npm ci --ignore-scripts`, `npm run postinstall`, `npm run build` (`npx grunt prod`) no node 24 (`engines` do upstream: `>=24 <27`); a saida `build/prod` vai para `/cyberchef/` do nginx-unprivileged
- `patch.mjs` insere o cabecalho Virki, oculta a barra de marca e suporte do upstream e carrega Sora; links discretos levam ao codigo original, codigo do Virki e licenca Apache-2.0
- Caminhos relativos (`publicPath: ""`): o app so funciona com barra final (`/cyberchef/`); `/cyberchef` redireciona no nginx do portal
- Menu: `app/src/external-tools/cyberchef.json` (um card, sem `replaces`)
- Limitacao conhecida: o ShowOnMap (Leaflet) carrega tiles/JS do unpkg.com em runtime; nao foi alterado, so registrado

## Atualizar para um novo commit

1. Escolha o commit novo em https://github.com/gchq/CyberChef (de preferencia o de uma tag `vX.Y.Z`; se for um commit de `master` sem tag, anote isso aqui) e copie o SHA completo de 40 caracteres.
2. Troque o valor padrao de `ARG CYBERCHEF_SHA` em `apps/cyberchef/Dockerfile` e atualize o SHA e a versao do `package.json` neste arquivo. Confira o campo `engines.node` do upstream: se mudar, ajuste `NODE_IMAGE`.
3. Reconstrua so este sub-app: `docker compose build cyberchef` e depois `docker compose up -d cyberchef` (o portal resolve o nome `cyberchef` por requisicao, entao nao precisa reiniciar).
4. Confira no navegador: `/cyberchef/` abre, uma receita simples (por exemplo From Base64) roda e `/cyberchef/LICENSE.txt` abre. Nao ha teste automatizado dos sub-apps no repo; registre no PR o que foi conferido de fato.
5. Abra PR com a mudanca do SHA. O build falha sozinho se o SHA nao existir ou nao bater (`git rev-parse HEAD` comparado com `CYBERCHEF_SHA`).

## Rollback

- Pelo git: reverta o commit que trocou o SHA (`git revert <commit>`) e reconstrua com `docker compose build cyberchef && docker compose up -d cyberchef`. O `CYBERCHEF_SHA` anterior fica no historico do `Dockerfile` (`git log -p apps/cyberchef/Dockerfile`).
- Sem mexer no git (urgencia local): `docker compose build --build-arg CYBERCHEF_SHA=<sha anterior> cyberchef`. Vale so para essa maquina; depois registre o mesmo valor no `Dockerfile`.
- Pela imagem: se a imagem anterior ainda estiver no cache local do Docker (`docker image ls`), marque-a de volta com `docker tag <id antigo> <nome da imagem do compose>` antes do `up -d`. O repo nao publica imagens em registry, entao nao ha tag de imagem para puxar; o caminho confiavel e reconstruir a partir do SHA.
- Depois do rollback, repita a conferencia do passo 4.
