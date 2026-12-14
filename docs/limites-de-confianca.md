# Limites de confiança

Este documento diz **onde o portal de ferramentas termina e o resto do ecossistema Virki começa**, o que cada contêiner pode alcançar e o que o navegador alcança. Baseado na leitura de `docker-compose.yml`, dos Dockerfiles, dos `nginx`, do código de `app/` e de `apps/virki-api/`; **nenhuma rede foi observada em execução** (ver [operação](operacao.md) e [wasm-cdn.md](wasm-cdn.md)).

## 1. O portal é separado do núcleo de autenticação do Virki

- O portal (este repo, `util.biel.dev.br` quando existir) é um conjunto de **sites estáticos**. Ele **não tem login, conta, sessão nem papéis**: quem abre o endereço usa todas as ferramentas.
- Não há código **OIDC, SSO ou OAuth** no `app/` fora das ferramentas de utilidade que apenas manipulam esses formatos (por exemplo, decodificar um token que o usuário cola). Nenhuma configuração de provedor de identidade, segredo de cliente ou URL de callback existe no repo ou no compose.
- **Nenhum cookie, token ou sessão é compartilhado** com o Virki ou com qualquer outro serviço. As configurações do nginx não definem cookies. O app guarda preferências no armazenamento do navegador (`localStorage`/service worker), que é por origem e não é lido por mais ninguém. Não foi feita uma auditoria de uso de cookies ferramenta por ferramenta; a ferramenta `cookies-parser` apenas interpreta texto colado.
- Não existe integração planejada nem feita com o núcleo de autenticação do Virki. Se um dia o portal for colocado atrás de um login (por exemplo, Cloudflare Access na frente, ver [plano de domínio](operacao.md#7-plano-de-integração-com-o-domínio-utilbieldevbr)), isso será **uma camada externa**, sem mudar o código das ferramentas, e o núcleo do Virki não passaria a confiar neste portal nem o contrário.
- Consequência para o domínio: se o portal e o app do Virki ficarem em subdomínios do mesmo domínio pai, cookies definidos para o domínio pai poderiam ser enviados a este portal. Ao escolher o domínio, **não** compartilhar cookies de sessão do Virki com `util.biel.dev.br` (cookies sem o atributo `Domain`, ou com `Domain` restrito ao host do núcleo). Pendente de decisão quando o domínio existir.

## 2. Código e dados do usuário

- As ferramentas de arquivos e texto rodam **no navegador** (JavaScript e WASM); esses arquivos e textos não são enviados ao portal e não há endpoint de upload. O Compose também tem a `virki-api` para operações de rede solicitadas pelo usuário e para o contador anônimo.
- Algumas ferramentas **chamam serviços externos a partir do navegador**, por escolha da ferramenta (ver seção 4). Nesses casos o dado consultado sai do navegador para o serviço externo, **sem passar pelo portal**. As operações de rede atendidas pela API enviam ao backend somente os parâmetros da operação solicitada, como host ou URL pública.
- O contador envia à API apenas o caminho do tool aberto. A API persiste somente caminho, dia UTC e contagem agregada no banco `virki_stats`; não guarda IP, user-agent, cookie nem outro identificador. O endereço IP é usado transitoriamente pelo limitador por IP do POST e não aparece nos logs do processo da API. A localização de estatísticas do Nginx desativa o log de acesso e redireciona seu log de erro a `/dev/null` em `/api/v1/stats/`, tanto na raiz quanto sob `BASE_URL`; os logs dos demais endpoints de `/api/` continuam ativos. Falhas de proxy para estatísticas ainda retornam erro genérico. `DNT: 1` e `Sec-GPC: 1` desativam a gravação daquela abertura. Detalhes e limites estão em [operação](operacao.md#11-contador-anônimo-de-ferramentas).
- Os 24 itens do it-tools e os 37 do MyIP que dependem de servidores upstream continuam fora do escopo (ver [estudos-servidor.md](estudos-servidor.md)); a API deste repo só atende suas rotas explícitas.
- Telemetria: o tracker do Plausible existe no código do it-tools, mas está **desligado por padrão** (`VITE_TRACKER_ENABLED`) e não tem domínio configurado.

## 3. O que cada contêiner alcança

| Contêiner | Porta no host | Entrada | Saída em execução (pelo código) | Volumes |
|---|---|---|---|---|
| `virki-os` (portal) | `127.0.0.1:8473` → 8080 | navegador do dono, pelo loopback | Proxy HTTP para os sub-apps, `virki-api` e, quando habilitado, `virki-auth`. | `./apps` somente leitura (configs nginx dos sub-apps) |
| `virki-api` | nenhuma | requisições encaminhadas pelo portal; não publica porta no host | Faz as operações de rede solicitadas para destinos públicos e conecta a `virki-db` somente pela rede interna `stats-db` para gravar/consultar contagens. | código da imagem; secret com caminho da URL do banco |
| `virki-auth` | nenhuma | requisições encaminhadas pelo portal; não publica porta no host | Acessa `virki-db` pela rede interna `auth-db`. | secrets de login; nenhum volume de host |
| `virki-db` | nenhuma | `virki-auth` em `auth-db` e `virki-api` em `stats-db`; sem porta publicada | PostgreSQL recebe conexões somente pelas duas redes internas (`internal: true`). | volume persistente `virki-db-data`, scripts de inicialização somente leitura e secrets |
| `virki-bentopdf` | nenhuma | portal | Nenhuma. Só serve arquivos. | nenhum |
| `virki-cyberchef` | nenhuma | portal | Nenhuma. | nenhum |
| `virki-omnitools` | nenhuma | portal | Nenhuma. | nenhum |
| `virki-whisper` | nenhuma | portal | Nenhuma. | nenhum |

Observações:

- A rede padrão do portal permite as comunicações entre portal, API e sub-apps. As redes `auth-db` e `stats-db` são `internal: true`: `virki-auth` não participa de `stats-db`, e `virki-api` não participa de `auth-db`. A API continua na rede padrão para receber o proxy e executar as operações explícitas de rede descritas acima.
- Os contêineres **não montam o socket do Docker nem diretórios arbitrários do host**; o portal monta `apps/` somente para leitura, e `virki-db` monta scripts de inicialização somente para leitura e o volume de dados. Valores secretos são montados como arquivos para `virki-auth`, `virki-api` e `virki-db`, não passados no ambiente como texto.
- Durante o **build** (`docker compose build`), as imagens baixam código e pesos da internet: GitHub (SHAs fixados), registro npm, jsDelivr, `cdn-wasm.b-cdn.net`, Hugging Face. Isso acontece no PC do dono, no momento do build, e não em execução.
- O proxy reencaminha `Host` e `X-Forwarded-For` aos sub-apps. Os sub-apps não usam esses cabeçalhos para autenticação.
- Os sub-apps ficam **na mesma origem** que o portal (mesmo host e porta, caminhos `/pdf/`, `/cyberchef/`, `/omni/`, `/whisper/`). Por isso, o JavaScript de um sub-app compartilha `localStorage`, service workers e cookies (se existissem) com o portal. Um sub-app comprometido (por exemplo, por atualização de upstream malévola) poderia ler os dados guardados pelos outros. A mitigação atual é o SHA fixado e a revisão de cada atualização ([operação](operacao.md#2-processo-de-atualização-por-upstream)); não há isolamento por origem.

## 4. O que o navegador alcança fora do portal

Chamadas feitas pelo navegador a serviços de terceiros, listadas nos documentos de origem. Nenhuma é bloqueada hoje (a CSP está **desativada**, ver [operação](operacao.md#4-o-que-ainda-falta-no-hardening)).

| Origem da chamada | Destino | Quando |
|---|---|---|
| it-tools: Remover fundo, Tradutor, Math OCR | `huggingface.co` | Na primeira execução da ferramenta (configurável por `tools-settings.json`). |
| it-tools: conversor de moedas | `cdn.jsdelivr.net` (`@fawazahmed0/currency-api@latest`) | Ao abrir a ferramenta. |
| it-tools: OCR de outros idiomas | `cdn.jsdelivr.net` | Ao usar um idioma além de `eng`/`chi_sim`. |
| it-tools: consulta DNS, RDAP | resolvedores DoH e `rdap.org` | Quando o usuário usa a ferramenta. |
| CyberChef: Show on map | `unpkg.com` (Leaflet) e provedores de mapa | Só nessa operação. |
| OmniTools | `api.iconify.design` (ícones), iframe `ghbtns.com`, jsDelivr/cdnjs em ferramentas fora das 67 do menu | Em toda página (ícones) ou na ferramenta. |
| BentoPDF, Whisper | Nenhuma conhecida em execução para os WASM e modelos (servidos localmente); demais chamadas não foram observadas | — |

A lista é o que **a leitura do código mostrou**. Uma observação de rede real ("rede observada", item da issue #1) continua **pendente**.

## 5. Quem confia em quem

- O dono confia no código do upstream **no SHA fixado**; não há assinatura nem verificação além do `git rev-parse`.
- O portal confia nos sub-apps de mesma origem (seção 3).
- O navegador confia nos serviços de terceiros da seção 4 apenas para as ferramentas que os usam.
- `virki-api` recebe somente o secret com a URL do papel `virki_stats` e não recebe o arquivo `db_password` usado pelo serviço de autenticação. Os bancos e papéis de estatísticas e autenticação são separados.
- Nenhum outro sistema do Virki confia no portal, e o portal não confia em nenhum sistema do Virki.
