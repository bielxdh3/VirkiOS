# Operação: atualização, hardening, rollback, limites e plano de domínio

Este documento descreve como manter o portal rodando no PC do dono. **Nada aqui foi executado como parte desta documentação**: os comandos são o procedimento previsto, a partir da leitura do `docker-compose.yml`, dos Dockerfiles e dos `nginx` do repo. O que for conferido de verdade deve ser registrado no PR da atualização.

Documentos relacionados: [licenças de terceiros](licencas-terceiros.md), [limites de confiança](limites-de-confianca.md), [dependências](dependencias.md), [CDN e WASM](wasm-cdn.md).

## 1. Como o portal é montado

- `docker compose up -d --build` sobe 5 contêineres: `virki-os` (portal, nginx servindo o build do it-tools em `app/`) e os sub-apps `virki-bentopdf` (`/pdf/`), `virki-cyberchef` (`/cyberchef/`), `virki-omnitools` (`/omni/`) e `virki-whisper` (`/whisper/`).
- Só o portal publica porta, e só em `127.0.0.1:${VIRKI_PORT:-8473}`. Os sub-apps ficam na rede interna do compose; o portal faz proxy por `apps/<nome>/nginx.conf` + `proxy.inc`.
- Nenhum sub-app tem código-fonte no repo: cada `Dockerfile` busca um **commit fixado** do upstream e confere com `git rev-parse HEAD`. Nada é deployado fora deste PC.

## 2. Processo de atualização, por upstream

Regra comum: atualizar **um upstream por vez**, em um branch próprio, e abrir PR (com `/orcauditor review`). Antes de abrir o PR: conferir a licença do novo commit (a licença pode mudar entre versões; já aconteceu com `ua-parser-js` e `@ffmpeg/core`), reconstruir só o serviço afetado e abrir a ferramenta no navegador. Os sub-apps não têm teste automatizado no repo; registre no PR o que foi de fato conferido.

### 2.1 Portal (fork it-tools)

- Origem: `sharevb/it-tools`, branch `chore/all-my-stuffs`, base atual no [app/UPSTREAM.md](../app/UPSTREAM.md).
- O código do fork está **copiado** em `app/` (diferente dos sub-apps), com as adaptações do Virki em `app/src/virki/` e em arquivos tocados por PRs anteriores.
- Procedimento: comparar o commit base com o novo (`git diff <base>..<novo>` no clone do fork), trazer as mudanças para `app/`, resolver conflitos com as adaptações do Virki, atualizar `pnpm-lock.yaml` e o SHA em `app/UPSTREAM.md`. Conferir `pnpm typecheck`, `pnpm lint`, `pnpm exec vitest run` e `pnpm build` (os mesmos passos do CI, `.github/workflows/ci.yml`). Refazer o [inventário de dependências](dependencias.md) se o `package.json` mudou.
- Cuidados: `docs/matriz-capacidades.md` tem a lista de ferramentas por fonte; ferramentas novas do fork podem duplicar sub-apps.

### 2.2 CyberChef

Ver "Atualizar para um novo commit" e "Rollback" em [apps/cyberchef/UPSTREAM.md](../apps/cyberchef/UPSTREAM.md). Resumo: trocar `CYBERCHEF_SHA`, `docker compose build cyberchef`, conferir `/cyberchef/` e `/cyberchef/LICENSE.txt`.

### 2.3 BentoPDF

1. Trocar `BENTOPDF_SHA` no `apps/bentopdf/Dockerfile` e o SHA em `apps/bentopdf/UPSTREAM.md`.
2. As versões de PyMuPDF e Ghostscript WASM e do tesseract.js são **lidas do próprio SHA** (`cdn-version.ts`, `package-lock.json`). A do CoherentPDF está fixa no Dockerfile (`CPDF=2.5.5`): conferir contra `src/js/utils/wasm-provider.ts` do novo SHA e a licença (ver [licencas-terceiros.md](licencas-terceiros.md)).
3. Conferir que o layout dos assets locais (`/pdf/wasm/...`) ainda corresponde ao de `scripts/prepare-airgap.sh` do upstream, e que o `nginx.conf` e os `security-headers*.conf` copiados do upstream continuam existindo.
4. Regenerar o menu (`app/src/external-tools/bentopdf.json`, via `gen-menu.mjs`, ver o UPSTREAM) e o `docs/pdf-it-tools-vs-bentopdf.md`/matriz se houver ferramentas novas.
5. Reconstruir: `docker compose build bentopdf && docker compose up -d bentopdf`. O `WASM_ORIGIN` é gravado no JS no build; se a porta ou o endereço de acesso mudar, é preciso reconstruir.

### 2.4 OmniTools

1. Trocar `OMNI_SHA` **nos dois lugares** do `apps/omnitools/Dockerfile` (estágios `source` e `build`) e em `UPSTREAM.md`.
2. O `patch.mjs` exige que cada trecho a trocar exista **exatamente uma vez**: se o upstream mudou, o build falha de propósito. Ajuste o patch, não afrouxe a verificação.
3. As versões dos assets locais (`FFMPEG_CORE_VERSION`, `PDFJS_VERSION`, `BIC_VERSION`, `GS_WASM_URL`/`GS_WASM_SHA256`) devem continuar iguais às URLs do código do novo SHA (ver "Versões que não estão fixadas" em [licencas-terceiros.md](licencas-terceiros.md)). Se o upstream trocar o `gs-worker.wasm`, o sha256 muda e o build falha; atualize só depois de conferir a origem.
4. Regenerar `omnitools.json` com `gen-menu.mjs` e conferir `redirects.conf` contra `app/src/virki/omni/migrated.ts` (o teste `migrated.test.ts` confere os dois).
5. Reconstruir: `docker compose build omnitools && docker compose up -d omnitools`.

### 2.5 Whisper (whisper.cpp)

1. Trocar `WHISPER_SHA` no `apps/whisper/Dockerfile` e em `UPSTREAM.md`; se o `emcmake` falhar, avaliar `EMSDK_IMAGE`.
2. O único patch no HTML troca o prefixo do Hugging Face por `/whisper/models/`; o build falha se sobrar `huggingface.co` no `index.html`. Se o upstream mudou o formato do `index.html`, ajustar o `sed`.
3. Modelos: `WHISPER_MODELS` (padrão `tiny base`) baixados no build, de `resolve/main`, sem checksum. Para trocar o conjunto: `docker compose build --build-arg WHISPER_MODELS="tiny base-q5_1" whisper`. Atualizar a tabela de pesos em [licencas-terceiros.md](licencas-terceiros.md).
4. Reconstruir: `docker compose build whisper && docker compose up -d whisper`.

### 2.6 MyIP (checklist de segurança)

O MyIP **não é sub-app nem fork**: só o checklist foi adaptado, em `app/src/tools/security-checklist/`, a partir do commit `bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf` (AGPL-3.0, citado nos cabeçalhos de `security-checklist.service.ts` e `security-checklist.vue`).

1. No repo `jason5ng32/MyIP`, comparar o commit atual com o novo nos arquivos `frontend/components/advanced-tools/SecurityChecklist.vue` e `locales/security-checklist/*.json`.
2. Atualizar `data/en.json` e `data/pt-BR.json`, e as regras de contagem/filtro em `security-checklist.service.ts` se mudaram.
3. Rodar, dentro de `app/`, `pnpm exec vitest run src/tools/security-checklist` (teste unitário existente) e atualizar o SHA nos dois cabeçalhos e na tabela de fontes de `docs/matriz-capacidades.md`.
4. As calculadoras e consultas de rede do MyIP **não foram importadas**; classificadas em [estudos-servidor.md](estudos-servidor.md).

## 3. Hardening: o que já existe

Lido dos arquivos do repo; nada disso foi testado contra um scanner de segurança.

| Item | Onde | Observação |
|---|---|---|
| Porta só em loopback | `docker-compose.yml` (`127.0.0.1:${VIRKI_PORT:-8473}:8080`) | Nada escuta em `0.0.0.0` do host. |
| Sub-apps sem porta no host | `docker-compose.yml` | Só o portal alcança os sub-apps, pela rede interna. |
| Contêineres só com arquivos estáticos | Dockerfiles dos 5 serviços | O estágio final é nginx servindo arquivos; não há backend de aplicação, banco de dados nem endpoint de upload. |
| nginx sem root | imagens `nginx-unprivileged` | Escutam em 8080 como usuário `nginx`. |
| COOP `same-origin` + COEP | `app/nginx.conf` (portal: `require-corp`), `apps/omnitools/site.conf` (`credentialless`), `apps/whisper/default.conf` (`require-corp` e `Cross-Origin-Resource-Policy same-origin`, com `always`), BentoPDF (próprios do upstream) | Necessário para `SharedArrayBuffer` (ffmpeg.wasm, whisper.wasm). No portal os `add_header` não usam `always`, então não saem em respostas de erro. |
| Cabeçalhos duplicados evitados | `apps/*/proxy.inc` | Um `add_header` no `location` impede herdar os do portal. |
| Montagem somente leitura | `docker-compose.yml` (`./apps:/etc/nginx/apps:ro`) | O portal só lê as configs dos sub-apps. |
| Pacotes do sistema atualizados no build | `apk upgrade --no-cache` nos Dockerfiles | Torna o build **menos** reproduzível (ver [licenças-terceiros.md](licencas-terceiros.md#3-versões-que-não-estão-fixadas)). |
| Código fixado | SHAs, `--frozen-lockfile`, sha256 do `gs-worker.wasm` | Evita mudar o código sem um commit. |
| Telemetria desligada por padrão | `app/src/config.ts` (`VITE_TRACKER_ENABLED` padrão `false`) | O tracker do Plausible só liga se a variável e o domínio forem definidos no build. |
| Nenhum deploy automático sem aprovação do dono | `.github/workflows/publish-images.yml`, `approve-release.yml` | O CI publica imagens só em `main`; quem aprova é o dono, por um workflow manual; a aplicação no servidor é feita por um agente no próprio servidor (seção 9). Nada chega ao servidor sozinho. |
| CSP e cabeçalhos do navegador | `app/nginx.conf` | CSP (permissiva), `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Permitted-Cross-Domain-Policies`, `Cross-Origin-Resource-Policy`, COOP e COEP, todos com `always`; testados em `scripts/test-nginx-config.sh`. |
| HSTS só quando veio por HTTPS | `app/nginx.conf`, `docker-entrypoint.d/17-resolve-trusted-proxy.envsh` | Ver a seção 8. A origem continua HTTP. |
| IP real do cliente | `app/nginx.conf` (`real_ip`), `apps/virki-api/src/server.mjs` | Só de um proxy confiável configurado (seção 8). |
| Log estruturado da API | `apps/virki-api/src/server.mjs` | Uma linha JSON por requisição de ferramenta, sem corpo (seção 8). |
| Limites de CPU e memória | `docker-compose.yml` (`mem_limit`, `cpus`) | Em todos os serviços; ajustáveis por variável (seção 8). |
| Endurecimento da API | `docker-compose.yml` | `read_only`, `cap_drop ALL` (só `NET_RAW`), `no-new-privileges`, `pids_limit`. |

## 4. O que ainda falta no hardening

**Pendente**: nada abaixo foi feito.

- **A CSP do portal é permissiva** (`unsafe-inline`, `unsafe-eval` e `https:` em quase tudo). Uma CSP restrita exige antes hospedar localmente o que hoje vem de CDN (ver [wasm-cdn.md](wasm-cdn.md)).
- Chamadas externas feitas **pelo navegador** continuam abertas: modelos do Hugging Face, dados de OCR e `@latest` de câmbio pelo jsDelivr, unpkg (Leaflet no CyberChef), `api.iconify.design` e iframe do GitHub no OmniTools, consultas DNS/RDAP de ferramentas do it-tools. Detalhes por sub-app em cada `UPSTREAM.md`.
- Os cabeçalhos do portal têm teste (`app/src/nginx-headers.test.ts` e `scripts/test-nginx-config.sh`, no CI); os sub-apps não têm teste de cabeçalhos.
- Sem restrição de rede dos contêineres (nenhuma rede `internal`, nenhum bloqueio de saída): é o padrão do Docker.
- Só a API tem endurecimento de contêiner (`read_only`, `cap_drop`, `no-new-privileges`); os sub-apps e o portal só têm limites de CPU e memória.
- Imagens base por tag (não por digest), exceto o `node` do `app/Dockerfile`.
- **Sem HTTPS na origem, de propósito**: a porta é HTTP em loopback e o TLS fica no túnel ou proxy na frente (seção 8). WebCrypto, service worker e `SharedArrayBuffer` funcionam em `127.0.0.1` por ser contexto seguro; qualquer acesso por outro host exige HTTPS.
- O `app/public/tools-settings.json` padrão é `{}`: as 24 ferramentas do it-tools que dependem de servidor continuam visíveis (ver [estudos-servidor.md](estudos-servidor.md)).

## 5. Rollback

O repo usa **merge commit** (sem squash), então cada PR mergeado é um único commit de merge.

1. Achar o merge: `git log --merges --oneline -n 20`.
2. Reverter: `git revert -m 1 <merge-commit>` (o `-m 1` mantém a linha principal). Abrir PR com o revert, como qualquer mudança.
3. Reconstruir **só o que mudou**: `docker compose build <serviço> && docker compose up -d <serviço>`; para o portal, `docker compose up -d --build virki-os` (o `virki-os` é o nome do serviço no compose). Para tudo: `docker compose up -d --build`.
4. Conferir a ferramenta afetada no navegador.

Pontos específicos:

- **Sub-apps (CyberChef, BentoPDF, OmniTools, whisper)**: o rollback é voltar o SHA anterior (`git revert` da troca de SHA). O SHA antigo continua no histórico do Dockerfile. Para uma emergência local: `docker compose build --build-arg <NOME_DO_SHA>=<sha anterior> <serviço>`, depois registrar o mesmo valor no Dockerfile.
- **Imagens**: a partir da seção 9 o CI publica as imagens no GitHub Packages (GHCR), por digest, só em `main`. O rollback em produção volta para o ponteiro/digests anteriores (o agente faz isso sozinho quando uma versão nova falha). A frase seguinte vale para o ambiente local: Se a imagem anterior ainda estiver no cache do Docker, dá para reutilizá-la com `docker tag`, mas o caminho confiável é reconstruir a partir do SHA.
- **Reprodutibilidade do rollback não é total**: `apk upgrade`, imagens base por tag e `resolve/main` do Hugging Face (ver [licenças-terceiros.md](licencas-terceiros.md#3-versões-que-não-estão-fixadas)) podem fazer a reconstrução diferir do que rodava antes. O código do upstream, esse sim, é idêntico.
- **Parar tudo**: `docker compose down`. Os sub-apps não têm volumes nem estado: não há dados a restaurar. O estado do usuário (por exemplo o progresso do checklist) fica, em geral, no `localStorage` do navegador, não no servidor (não auditado ferramenta por ferramenta).

## 6. Limites operacionais

- **Máquina**: o build do BentoPDF e do OmniTools usa `NODE_OPTIONS=--max-old-space-size=3072` (até ~3 GB de heap de Node por build), e o do portal também compila um app grande. Evite reconstruir tudo em paralelo com outras cargas pesadas; reconstrua um serviço por vez.
- **Disco**: imagens grandes. Referências já documentadas: modelos whisper `tiny` ~75 MiB e `base` ~142 MiB (cópias no contêiner), LibreOffice WASM do BentoPDF ~78 MB (`soffice.wasm.gz` + `soffice.data.gz`), `gs.wasm` do portal ~16 MB. Tamanho total das imagens **não foi medido**.
- **Origem de acesso**: o BentoPDF grava `http://127.0.0.1:<porta>` no JS no build (`WASM_ORIGIN`) e seus workers exigem a mesma origem. Abrir o portal por outro endereço (por exemplo `localhost` em vez de `127.0.0.1`) faz os WASM do BentoPDF falharem. Mudar `VIRKI_PORT` exige reconstruir o `bentopdf`.
- **Trailing slash**: os sub-apps usam caminhos relativos; `/cyberchef/` precisa da barra final (o portal redireciona `/cyberchef`).
- **Memória e tempo no navegador**: tudo é processado no navegador do usuário; arquivos grandes de PDF, vídeo ou áudio, e a transcrição, dependem da RAM do aparelho. **Esses limites não foram medidos** (a medição da transcrição e dos testes de imagens reais continua pendente na issue #1).
- **Rede de terceiros**: ferramentas que dependem de CDN ou de API externa não funcionam offline (ver [wasm-cdn.md](wasm-cdn.md)).
- **Sem usuário, sem autenticação, sem armazenamento no servidor**: o portal não guarda arquivos nem contas.

## 7. Plano de integração com o domínio `util.biel.dev.br`

> **Isto é só um PLANO.** Nenhuma alteração de DNS, Cloudflare Tunnel, proxy reverso, certificado ou deploy foi feita nem está autorizada. Hoje tudo roda apenas em `127.0.0.1` no PC do dono. Executar qualquer parte deste plano depende de decisão e autorização explícitas do dono.

### Pré-requisitos no código (não feitos)

- O `WASM_ORIGIN` do BentoPDF agora é configurável (`VIRKI_WASM_ORIGIN`, seção 8): para servir em `https://util.biel.dev.br`, definir a variável e reconstruir o `bentopdf`. O padrão continua `http://127.0.0.1:<porta>`.
- Decidir a CSP e os cabeçalhos pendentes (seção 4) antes de expor a terceiros.
- Decidir como apontar para o código-fonte exato dos componentes AGPL (ver nota de AGPL em [licenças-terceiros.md](licencas-terceiros.md#nota-sobre-agpl)).
- Decidir sobre as ferramentas de servidor visíveis por padrão e sobre as chamadas externas listadas na seção 4.

### Opção A: Cloudflare Tunnel

- `cloudflared` rodando no próprio PC, com um túnel nomeado que encaminha `util.biel.dev.br` para `http://127.0.0.1:8473`.
- Vantagens: sem abrir porta no roteador, TLS no edge da Cloudflare, o compose continua publicando só em loopback.
- Pontos de atenção: o PC precisa ficar ligado; o domínio precisa estar em uma zona Cloudflare; COOP/COEP do portal têm de passar intactos (não ativar nada na Cloudflare que reescreva esses cabeçalhos); considerar Cloudflare Access se o acesso não for público; credenciais do túnel nunca vão para o repo.

### Opção B: proxy reverso próprio (Caddy, nginx ou Traefik) no PC

- Proxy na máquina, com TLS (Let's Encrypt), encaminhando para `127.0.0.1:8473`; exige registro DNS `A/AAAA` e portas 80/443 abertas, IP público ou DDNS.
- Pontos de atenção: manter COOP/COEP; adicionar HSTS no proxy; limites de tamanho e de tempo de requisição; superfície de ataque maior que na opção A.

### Em qualquer opção

- A origem pública precisa ser HTTPS (WebCrypto, service worker e `SharedArrayBuffer` exigem contexto seguro).
- O compose continua publicando só em `127.0.0.1`; o proxy ou o túnel fica **na frente**, não no lugar.
- Rollback do domínio: desligar o túnel ou o proxy volta o portal a ser só local; o rollback do código segue a seção 5.
- Antes de qualquer exposição: CSP e cabeçalhos ativos e testados, `WASM_ORIGIN` ajustado, revisão das chamadas externas e decisão do dono por escrito na issue #1.

## 8. Atrás de TLS: variáveis, HSTS, IP real, logs e limites

Tudo aqui é configuração do `docker compose`; o padrão (nenhuma variável definida) se comporta como antes, exceto pelos cabeçalhos extras e pelos limites de recursos. Nada disso faz deploy: só prepara o portal para ficar atrás de um túnel ou proxy que o dono escolher (seção 7).

### 8.1 TLS na frente e HSTS

- **A origem fala só HTTP** (`8080` dentro do contêiner, `127.0.0.1:8473` no host). O TLS **tem de ser terminado na frente**: Cloudflare Tunnel (opção A) ou proxy reverso com certificado (opção B). Sem isso, nada do que está aqui vale.
- O portal envia `Strict-Transport-Security` **somente** quando a requisição veio de um proxy confiável **e** esse proxy mandou `X-Forwarded-Proto: https`. Numa resposta HTTP simples o navegador ignoraria o cabeçalho, então ele nunca sai da origem sozinho.
- O proxy da frente **precisa** enviar `X-Forwarded-Proto` (Cloudflare Tunnel e Caddy/nginx/Traefik enviam por padrão ou com uma linha de configuração) e o endereço dele tem de estar em `VIRKI_TRUSTED_PROXY_CIDR`.
- `VIRKI_HSTS_MAX_AGE` (segundos, padrão `31536000`, um ano). Sem `includeSubDomains` nem `preload`: isso é decisão do dono, porque afeta o domínio inteiro. Para testar com cuidado, começar com um valor baixo (por exemplo `600`).

### 8.2 IP real do cliente

| Variável (no `.env` ou no ambiente do compose) | Padrão | Efeito |
|---|---|---|
| `VIRKI_TRUSTED_PROXY_CIDR` | vazio | Lista separada por vírgula de IPs/CIDRs dos proxies confiáveis, por exemplo `172.18.0.0/16,::1`. Vazio = não confiar em ninguém: nada de `real_ip`, nada de HSTS. |
| `VIRKI_TRUSTED_PROXY_HEADER` | `X-Forwarded-For` | Cabeçalho de onde o nginx lê o IP real (com `real_ip_recursive on`). No Cloudflare Tunnel o conector costuma chegar de dentro do Docker; conferir o IP de origem nos logs antes de fixar o CIDR. |

- Com um proxy confiável configurado, o nginx troca `$remote_addr` pelo IP real e o repassa à API em `X-Real-IP`; o limite de taxa da API passa a ser por usuário e não por proxy.
- A API só acredita em `X-Real-IP` quando `TRUSTED_PROXY=1` (o compose já define isso para o contêiner `virki-api`, que só o nginx do portal alcança). Fora do compose, o padrão é ignorar o cabeçalho e usar o endereço do socket.
- Não use `0.0.0.0/0` em produção: qualquer cliente poderia forjar o IP e o HSTS.

### 8.3 Logs da API

- A API escreve uma linha JSON por requisição de ferramenta em `stdout` (`docker compose logs virki-api`): `{"ts","level","event":"access","method","path","status","duration_ms","client"}`. Eventos extras: `rate_limited` e `blocked` (alvo privado, `SSRF_BLOCKED`) em nível `warn`, e `error` (falha do servidor ou do destino) em nível `error`.
- **Nunca** entram corpo da requisição (alvos, URLs, hosts), query string nem mensagem de erro. O `health` não é registrado. O campo `client` é um IP: trate o log como dado pessoal e limite a retenção.
- O Docker guarda esses logs sem rotação por padrão; para um deploy, configurar `logging.options.max-size` no compose ou no `daemon.json`.

### 8.4 BentoPDF por domínio

- `VIRKI_WASM_ORIGIN` (padrão `http://127.0.0.1:<VIRKI_PORT>`) é gravado no JS do BentoPDF **no build**. Para o domínio público: `VIRKI_WASM_ORIGIN=https://util.biel.dev.br docker compose up -d --build bentopdf`. Trocar o valor exige reconstruir o `bentopdf`.

### 8.5 Limites de CPU e memória

| Serviço | Memória (padrão) | CPU (padrão) | Variáveis |
|---|---|---|---|
| `virki-os` (portal) | `512m` | `1.0` | `VIRKI_OS_MEM_LIMIT`, `VIRKI_OS_CPUS` |
| `virki-api` | `256m` | `0.5` | `VIRKI_API_MEM_LIMIT`, `VIRKI_API_CPUS` |
| `bentopdf` | `256m` | `0.5` | `VIRKI_BENTOPDF_MEM_LIMIT`, `VIRKI_BENTOPDF_CPUS` |
| `cyberchef` | `256m` | `0.5` | `VIRKI_CYBERCHEF_MEM_LIMIT`, `VIRKI_CYBERCHEF_CPUS` |
| `whisper` | `256m` | `0.5` | `VIRKI_WHISPER_MEM_LIMIT`, `VIRKI_WHISPER_CPUS` |
| `omnitools` | `256m` | `0.5` | `VIRKI_OMNITOOLS_MEM_LIMIT`, `VIRKI_OMNITOOLS_CPUS` |

Os valores são para servir arquivos estáticos e proxy; o trabalho pesado roda no navegador do usuário. Se algum serviço for morto por falta de memória (`docker inspect` mostra `OOMKilled`), subir o limite dele.

### 8.6 Como conferir

- `python3 scripts/test_compose_config.py`: limites, `VIRKI_WASM_ORIGIN` e variáveis de proxy no compose (não constrói nada).
- `sh scripts/test-nginx-config.sh`: sobe só o nginx do portal com a configuração real e confere cabeçalhos, HSTS e IP real (precisa de Docker e da imagem `nginx/nginx-unprivileged:alpine`).
- Os dois rodam no CI (`.github/workflows/ci.yml`). Não foram validados atrás de um túnel ou proxy real: isso só pode ser feito no deploy.

## 9. Empacotamento, atualização automática, backup e monitoramento

Segue o modelo do Virki (ponteiro de aprovação + agente puxador no servidor, sem SSH vindo do GitHub). **Nada disso faz deploy por si só**: o workflow de publicação só empurra imagens depois do merge em `main`, e o agente vem desligado.

### 9.1 Imagens no GitHub Packages

- `.github/workflows/publish-images.yml` constrói as seis imagens (`virkios-portal`, `-api`, `-bentopdf`, `-cyberchef`, `-omnitools`, `-whisper`) em `ghcr.io/bielxdh3/`. Em **pull request** só constrói (ensaio: sem login, sem push, sem atestado). Em `main` empurra com a tag `sha-<commit>`, gera o **atestado de proveniência** e guarda os digests no artefato `release-digests`.
- O BentoPDF grava a origem pública no build: `WASM_ORIGIN` vem da variável do repositório `VIRKI_PUBLIC_ORIGIN` (padrão `https://util.biel.dev.br`). Se o domínio mudar, mudar a variável e publicar de novo.
- O Plausible do portal usa variáveis de **Settings → Secrets and variables → Actions → Variables** (não Secrets): `VITE_TRACKER_ENABLED` (`false` quando ausente), `VITE_PLAUSIBLE_DOMAIN` (por exemplo `util.biel.dev.br`) e `VITE_PLAUSIBLE_API_HOST` (origem HTTPS, sem caminho, por exemplo `https://stats.example.com`). Para ativar, definir `VITE_TRACKER_ENABLED=true` e os dois valores de domínio/API. Sem as variáveis, o tracker fica desligado; a CSP inclui a origem Plausible como fonte explícita somente quando ela é configurada e validada. `connect-src` mantém as fontes gerais `http:` e `https:` necessárias às ferramentas que consultam destinos escolhidos pelo usuário. A mudança entra na próxima imagem `portal` publicada.
- Os pacotes devem ser **privados**; o servidor lê com um token só de leitura (abaixo).

### 9.2 Compose de produção

`docker-compose.prod.yml`: os mesmos seis serviços, mas só com `image: ...@sha256:<digest>` (variáveis `VIRKI_<SERVIÇO>_DIGEST`, obrigatórias; sem `build:`), healthcheck em todos, rotação de logs (`VIRKI_LOG_MAX_SIZE`, `VIRKI_LOG_MAX_FILE`, padrão 10m x 3) e limites de CPU/memória (seção 8.5). O `docker-compose.yml` de desenvolvimento também ganhou healthchecks e rotação de logs.

### 9.3 Aprovar e aplicar

1. Depois do merge, o workflow **Publish images** roda em `main`. O dono abre **Actions -> Approve release**, informa o `run_id` dessa execução e aprova (ambiente `production`, só o dono, só em `main`). O workflow confere que a execução é do commit atual, baixa os digests, **verifica o atestado de cada imagem** e grava o ponteiro `pointer.json` na branch `deploy-approval`.
2. No servidor, o **agente** (`scripts/deploy/approval-agent.mjs`, timer do systemd a cada 5 minutos, com `flock`) lê o ponteiro, confere o formato (commit de 40 hex, só digests `sha256`), confere que o commit está em `main`, faz o backup da configuração, atualiza o checkout do repo para o commit aprovado (os `nginx.conf` dos sub-apps vêm dele), faz `docker login` (token pelo stdin), `compose pull`, `compose up -d --wait` e testa `/` e `/api/health`.
3. Se algo falhar, o agente **volta para a versão anterior**, registra a falha e **não tenta de novo** o mesmo ponteiro. Uma tentativa que morreu no meio (estado `attempted`) **bloqueia** as próximas até um operador olhar e limpar `attempted` em `state.json`.
4. Instalação (uma vez, no servidor Linux): usuário `virkios`; checkout em `/srv/virkios`; copiar `deploy/env.production.example` para `/etc/virkios/agent.env` (`chmod 600`) e preencher; `mkdir /var/lib/virkios /var/backups/virkios` (`chmod 700`, dono `virkios`; o serviço systemd só escreve nesses dois diretórios e em `/srv/virkios`, então os dois precisam existir); copiar `deploy/systemd/virkios-agent.{service,timer}` para `/etc/systemd/system/`; `systemctl enable --now virkios-agent.timer`. Começar com `VIRKIOS_AUTOMATED_DEPLOY_ENABLED=false`, rodar o agente à mão uma vez (ele deve recusar), e só então ligar.
5. Tokens: `GHCR_READ_TOKEN` = PAT clássico **só** com `read:packages`; `GH_TOKEN` = token fino com Contents e Actions somente leitura. Ficam só em `/etc/virkios/agent.env`.

### 9.4 Backup e restauração da configuração

- O backup da configuração precisa incluir o `.env.production` e `docker-compose.prod.yml` do checkout, `/etc/virkios/agent.env` (todos os valores `VIRKI_*` e `VIRKIOS_*`, incluindo o client ID OIDC, mais `GHCR_READ_TOKEN` e `GH_TOKEN`), os arquivos de segredo `oidc_client_secret`, `db_password`, `rp_encryption_key` e `stats_database_url` em `/etc/virkios/secrets`, as cópias instaladas dos units `virkios-agent.service` e `virkios-agent.timer`, e `/var/lib/virkios/state.json`. O código, os units versionados e as imagens/digests publicados têm cópia no GitHub; `state.json` preserva o estado local do agente.
- Configure `VIRKIOS_BACKUP_COMMAND` em `/etc/virkios/agent.env` para executar a lista completa abaixo; um comando que inclui só `.env.production` e `docker-compose.prod.yml` não cobre a recuperação do agente nem do serviço de autenticação. Confirme que o usuário do agente pode ler os arquivos selecionados, sem afrouxar as permissões do diretório de segredos.
- Para incluir caminhos de diretórios diferentes, execute a ferramenta com `/` como raiz e liste caminhos relativos à raiz. Exemplo de backup manual como root:

  ```sh
  cd /srv/virkios
  sudo env VIRKIOS_BACKUP_PASSPHRASE_FILE=/etc/virkios/backup.pass \
    node scripts/deploy/backup-config.mjs backup / \
    /var/backups/virkios/config-latest.vkbak \
    srv/virkios/.env.production \
    srv/virkios/docker-compose.prod.yml \
    etc/virkios/agent.env \
    etc/virkios/secrets/oidc_client_secret \
    etc/virkios/secrets/db_password \
    etc/virkios/secrets/stats_database_url \
    etc/virkios/secrets/rp_encryption_key \
    etc/systemd/system/virkios-agent.service \
    etc/systemd/system/virkios-agent.timer \
    var/lib/virkios/state.json
  ```

- Para validar ou restaurar em um host novo, copie a senha para um arquivo externo com modo `600` e restaure primeiro em uma pasta vazia:

  ```sh
  sudo env VIRKIOS_BACKUP_PASSPHRASE_FILE=/root/restore.pass \
    node scripts/deploy/backup-config.mjs restore \
    /var/backups/virkios/config-latest.vkbak /var/tmp/virkios-restore
  ```

  Confira o conteúdo restaurado em `/var/tmp/virkios-restore` e copie os arquivos para os caminhos absolutos só depois de revisar a configuração.

- O arquivo `.vkbak` usa AES-256-GCM com chave derivada por scrypt e modo `600`; a senha vem de `VIRKIOS_BACKUP_PASSPHRASE_FILE` (arquivo `chmod 600`, mínimo 12 caracteres), nunca da linha de comando. O agente deve executar esse conjunto completo antes de cada deploy (`VIRKIOS_BACKUP_COMMAND`). Os tokens de leitura do GitHub ficam apenas no backup cifrado; se forem perdidos, emita tokens novos com os mesmos escopos mínimos. Não inclua o arquivo da senha do backup no próprio arquivo cifrado.
- O volume e os dumps PostgreSQL ficam fora deste backup de configuração. `virki_os_auth` contém transações de login e sessões de curta duração e pode ser recriado vazio; usuários fazem login novamente. O dump separado de `virki_stats` é opcional e pode ser feito quando se deseja preservar as contagens, conforme a seção 11. Não inclua transações ou sessões de autenticação no backup de configuração.
- A seção 7 descreve o Cloudflare Tunnel como externo ao stack do VirkiOS e ainda sujeito a decisão; o repositório não define um caminho canônico para o token ou a configuração. Mantenha no gerenciador de senhas do dono o nome/ID do túnel, hostname, conta e referência/local do arquivo de configuração; guarde o token ou arquivo de credenciais em backup cifrado separado. Se o `cloudflared` for instalado no mesmo host, acrescente o caminho relativo exato do arquivo de configuração/credencial à lista acima. Nunca registre o token em Git, documentação pública ou testes.
- Para restaurar, copie o `.vkbak` e o arquivo externo da senha para um host controlado. Restaure primeiro em uma pasta vazia para inspecionar os caminhos e permissões; em seguida, como root, copie os arquivos para seus caminhos absolutos, recrie `/etc/virkios/secrets` com modo `700` e os modos dos secrets conforme as seções 10.3 e 11, e restaure os units para `/etc/systemd/system/`. Reponha o `.env.production` e os secrets antes de iniciar o Compose; restaure dono e modo `700` de `/var/lib/virkios` e `/var/backups/virkios`, execute `systemctl daemon-reload` e reative o timer do agente só depois de conferir `state.json`. A senha fica fora do servidor e o `.vkbak` deve ser copiado para armazenamento cifrado fora da máquina.

### 9.5 Monitoramento (uptime)

- Cada serviço tem healthcheck do Docker (`docker compose ps` mostra `healthy`).
- Monitor externo (UptimeRobot, Uptime Kuma ou verificação de saúde da Cloudflare): `GET https://util.biel.dev.br/` (esperado 200) e `GET https://util.biel.dev.br/api/health` (esperado 200 com `{"status":"ok"}`), a cada 1 a 5 minutos, alerta depois de 2 falhas seguidas, para o e-mail ou Telegram do dono. Não use ferramentas de servidor (ping, portas) como verificação.
- Logs: `docker compose logs virki-api` (JSON, seção 8.3) e `journalctl -u virkios-agent` para o agente.

## 10. Entrar com o Virki (ferramentas que exigem conta)

Só uma ferramenta exige conta hoje: o conversor de ebooks (Calibre), que ainda não foi construído (a página já existe e mostra "ainda não está disponível" depois do login). **Todas as outras ferramentas continuam abertas e não fazem nenhuma chamada ao serviço de login.** A escolha de quem exige conta é do dono (planilha da issue #56, ver `virki-auth-policy.md` no AI-Memory).

### 10.1 Como funciona

- O Virki (`https://portal.biel.dev.br`) é o provedor de identidade. O VirkiOS **não tem sistema de usuários próprio**: o serviço `virki-auth` (`apps/virki-auth/`, ver `UPSTREAM.md`) é um cliente OIDC confidencial (Authorization Code + PKCE S256, `client_secret_basic`, ID token ES256), copiado do SDK `@virki/oidc-node` e do exemplo do Virki (`docs/sso-node-sdk.md` no repositório do Virki).
- **Quem entra:** só as contas que o ADMIN liberar no Hub do Virki (Hub > Acessos) para a conexão do VirkiOS. Conta sem liberação volta para a página com a mensagem "peça a liberação ao administrador".
- O navegador só recebe o cookie `__Host-virki-rp-session` (identificador aleatório, `Secure`, `HttpOnly`, `SameSite=Lax`, sem `Domain`). Nenhum token vai para o navegador, nenhuma sessão é compartilhada com o Virki. A sessão local dura 8 horas.
- No nginx: `/auth/*` vai para o serviço; `/auth/verify` e `/auth/health` são internos. As rotas de servidor de ferramentas com login ficam em `/api/v1/private/` e só abrem depois que o serviço confirma uma sessão viva (`auth_request`); se o serviço estiver fora, respondem 503 (falham fechadas). Na página, a ferramenta marcada `requiresLogin` só é montada depois da confirmação.

### 10.2 Banco de dados próprio

- PostgreSQL exclusivo do VirkiOS (`virki-db`, `postgres:17-alpine` por digest), **separado do banco do Virki**. Ele atende dois bancos lógicos separados: `virki_os_auth` na rede interna `auth-db` e `virki_stats` na rede interna `stats-db`. Nenhum publica porta; ambos usam o volume persistente `virki-db-data`.
- Senhas e URLs do banco só por arquivos secret do Docker. `virki_os_auth` guarda fluxos de login, logins pendentes e sessões (de vida curta e cifrados onde importa); `virki_stats` guarda somente contagens diárias anônimas (seção 11).
- Limpeza: o serviço de autenticação apaga as linhas vencidas das três tabelas de `virki_os_auth` ao iniciar e a cada 10 minutos (os três `DELETE` do SDK, pelo relógio do banco). As contagens de `virki_stats` não têm expurgo automático.
- **Backup de autenticação**: continua sendo só o esquema, sem sessões nem transações: `sh scripts/deploy/backup-auth-db.sh virki-db virki_os_auth virki_os_auth > auth-schema.sql`. Restaurar = banco vazio + esse arquivo (ou só iniciar o serviço, que cria as tabelas): **todo mundo entra de novo**. `scripts/test-auth-db-backup.sh` prova isso. Esse backup não inclui as contagens; para copiá-las, siga a seção 11. As senhas e chaves ficam no backup de configuração (seção 9.4).

### 10.3 Registrar o VirkiOS no Virki (uma vez, feito pelo ADMIN)

1. Hub do Virki > **Conexões** > nova conexão: nome `Virki OS`, origem canônica `https://util.biel.dev.br`, lista exata de callbacks com **uma** entrada: `https://util.biel.dev.br/auth/callback`, habilitada.
2. Copiar o **client id** e o **client secret** (o secret aparece só uma vez; rotacionar gera outro).
3. Hub > **Acessos**: liberar cada conta que pode usar as ferramentas com login. Sem liberação, o emissor nega.
4. No servidor, criar os três arquivos de autenticação em `/etc/virkios/secrets` (diretório `0700`, arquivos `0444`): `oidc_client_secret` (o secret do passo 2), `db_password` (`openssl rand -hex 24`) e `rp_encryption_key` (64 hex: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`). Para o contador também é necessário `stats_database_url`, no formato descrito na seção 11; ele usa uma senha aleatória própria, distinta de `db_password`.
5. Em `/etc/virkios/agent.env`: `VIRKI_PUBLIC_ORIGIN=https://util.biel.dev.br`, `VIRKI_OIDC_ISSUER=https://portal.biel.dev.br`, `VIRKI_OIDC_CLIENT_ID=<client id>`, `VIRKI_SECRETS_DIR=/etc/virkios/secrets` (modelo em `deploy/env.production.example` e `.env.example`).
6. Nunca colocar esses valores no repositório, em logs ou no navegador. Rotação do secret: gerar outro no Hub, trocar o arquivo, `docker compose ... up -d virki-auth`.

### 10.4 Rodando localmente

O serviço só aceita origem `https` exata, então **o login só funciona com o domínio público** (ou um túnel HTTPS de teste). Localmente o perfil `auth` do compose (`docker compose --profile auth up`) sobe o banco e o serviço, mas sem um cliente registrado o serviço não inicia (falha com mensagem genérica) e as ferramentas com login ficam travadas ("login indisponível"). Os testes do fluxo completo usam um emissor falso local e um PostgreSQL de teste (`apps/virki-auth/test/flow.integration.test.mjs`).

### 10.5 Problemas comuns

- "O login está indisponível": o serviço `virki-auth` ou o banco estão fora (`docker compose ps`, `docker compose logs virki-auth`); as ferramentas abertas continuam funcionando.
- Volta com "peça a liberação": a conta não foi liberada em Hub > Acessos para a conexão do VirkiOS.
- Volta sem entrar, sem mensagem: callback diferente do registrado (a lista tem de ser exata) ou relógio do servidor fora de hora.

## 11. Contador anônimo de ferramentas

O portal pode registrar aberturas para ordenar a lista de ferramentas mais usadas. `POST /api/v1/stats/tool-open` recebe um `toolId` que corresponde a um caminho do catálogo e responde `204`. `GET /api/v1/stats/top?limit=8` retorna `{ "tools": [{ "toolId": "/json-prettify", "count": 42 }] }`: soma as contagens dos últimos 30 dias UTC, incluindo hoje, usa limite padrão 8 (intervalo permitido de 1 a 20) e mantém o top 20 em cache por cinco minutos.

O banco `virki_stats`, no mesmo servidor PostgreSQL `virki-db`, usa o papel `virki_stats` e guarda somente caminho da ferramenta, dia UTC e contagem agregada. Não guarda IP, user-agent, cookie nem outro identificador. O POST usa o limitador por IP já existente; o endereço é usado durante a requisição e não é gravado na base. O processo da API omite dados de cliente nos logs dessas rotas. A localização dedicada do Nginx usa `access_log off` e redireciona o log de erro a `/dev/null` para `/api/v1/stats/`, tanto na raiz quanto sob `BASE_URL`; os logs de acesso e erro seguem ativos nos outros endpoints de `/api/`. Falhas do proxy para estatísticas ainda respondem com `503` genérico. `DNT: 1` ou `Sec-GPC: 1` faz o POST responder `204` sem gravar. Se a URL secreta estiver vazia ou o banco estiver indisponível, o POST continua respondendo `204` sem contagem; o GET responde `503` com erro genérico. A indisponibilidade do contador não derruba a API nem o healthcheck.

### Ativar no desenvolvimento

O `virki-db` fica no perfil `auth`, pois atende tanto o banco de login quanto o de estatísticas. Para habilitar a gravação, crie uma URL secreta e indique seu caminho no `.env`:

```sh
mkdir -p secrets
chmod 700 secrets
(umask 077; printf 'postgresql://virki_stats:%s@virki-db:5432/virki_stats\n' "$(openssl rand -hex 24)" > secrets/stats_database_url)
chmod 0444 secrets/stats_database_url
```

Defina `VIRKI_STATS_DATABASE_URL_FILE=./secrets/stats_database_url` no `.env` (copie `.env.example` como base). Depois, suba o banco e a API:

```sh
docker compose --profile auth up -d virki-db
docker compose up -d virki-api
```

Sem `VIRKI_STATS_DATABASE_URL_FILE`, o Compose usa o placeholder vazio `apps/virki-api/db/unconfigured-stats-url`: o restante da API funciona, mas o contador fica desativado.

### Produção, segredo e migração

Em produção, `VIRKI_STATS_DATABASE_URL_FILE` pode apontar para outro arquivo; por padrão, o Compose lê `${VIRKI_SECRETS_DIR}/stats_database_url` (normalmente `/etc/virkios/secrets/stats_database_url`). Crie o diretório de segredos com modo `0700`, o arquivo com modo `0444`, e use uma URL no formato `postgresql://virki_stats:<48 caracteres hexadecimais minúsculos>@virki-db:5432/virki_stats`. Gere os 48 caracteres com `openssl rand -hex 24`; não coloque a URL no Git nem em variável de ambiente com o valor do segredo. O Compose monta o arquivo como secret para a API e para o banco; no contêiner da API o caminho é `/run/secrets/virki_stats_database_url` (`STATS_DATABASE_URL_FILE`).

No primeiro bootstrap de um volume novo, `10-tool-stats.sh` cria ou atualiza o papel e o banco, revoga acesso público ao banco de estatísticas e aplica `20-tool-stats.sql`. Os scripts são idempotentes. Em uma instalação que já tenha o volume `virki-db-data`, o entrypoint oficial do PostgreSQL **não** executa novamente os arquivos de `docker-entrypoint-initdb.d`; depois de atualizar o Compose e criar o secret, rode a migração uma vez, sem apagar o volume:

```sh
# Desenvolvimento
docker compose --profile auth exec virki-db sh /docker-entrypoint-initdb.d/10-tool-stats.sh

# Produção (carregue o mesmo arquivo de ambiente usado no Compose)
docker compose --env-file .env.production -f docker-compose.prod.yml exec virki-db sh /docker-entrypoint-initdb.d/10-tool-stats.sh
```

O banco não tem porta publicada. `virki-api` alcança `virki-db` pela rede interna `stats-db`; o serviço de autenticação usa a rede interna separada `auth-db`. As duas bases compartilham o servidor e o volume persistente, mas têm papéis e bancos distintos.

### Backup e retenção

O backup de configuração e o backup de esquema do login não incluem as contagens. Se for necessário preservá-las, faça um dump separado; ele contém somente o esquema e os agregados de ferramenta/dia, sem dados pessoais:

```sh
docker compose --profile auth exec -T virki-db pg_dump --format=custom -U virki_stats -d virki_stats > virki-stats.dump
```

As contagens diárias são mantidas no banco; não há expurgo automático. O endpoint público soma somente os últimos 30 dias UTC. Apagar um dump elimina a cópia de backup; apagar o volume elimina o histórico guardado no servidor.
