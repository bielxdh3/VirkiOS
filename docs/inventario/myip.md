# MyIP (ipcheck.ing): inventário de ferramentas e funcionalidades

Repo: `jason5ng32/MyIP` (SHA bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf). Caminhos de evidência relativos à raiz do repo.

**Total: 45 funcionalidades** (19 ferramentas de `frontend/data/tools.js` + 26 funcionalidades da página principal e transversais).

**Licença:** GNU Affero General Public License v3 (AGPL-3.0), primeira linha de `LICENSE`.

**Contagem por "Onde roda":**
- browser: 8
- browser → externo (chamada direta do cliente a API ou site de terceiros): 8
- backend próprio (sem API externa, dados locais ou armazenamento próprio): 6
- backend próprio → API externa (proxy do backend para terceiros): 23
- indeterminado: 0

Regra usada: quando a ação chama `/api/*` do próprio projeto, o item é "backend próprio" e o upstream é a API externa que o handler chama. Quando o browser chama terceiros direto, é "browser → externo".

| Ferramenta | Categoria | Onde roda | Evidência |
|---|---|---|---|
| Ping test (`pingtest`) | Rede | browser → externo (Globalping, POST direto em `api.globalping.io/v1/measurements`; lista de probes via `/api/globalping-probes`, que o backend busca em `api.globalping.io/v1/probes`) | `frontend/components/advanced-tools/GlobalLatencyTest.vue`; `frontend/composables/use-globalping-measurement.js:66`; `api/globalping-probes.js` |
| MTR test (`mtrtest`) | Rede | browser → externo (Globalping, mesma API direta) | `frontend/components/advanced-tools/MtrTest.vue`; `frontend/composables/use-globalping-measurement.js:66` |
| Rule test (`ruletest`) | Rede | browser → externo (`fetch` direto a `https://{site}/cdn-cgi/trace`) | `frontend/components/advanced-tools/RuleTest.vue:139-141` |
| DNS resolver (`dnsresolver`) | Rede | backend próprio → API externa (resolvedores públicos por UDP e DoH: cloudflare-dns.com, dns.google, dns.adguard.com, dns.alidns.com, doh.dns.sb) | `api/dns-resolver.js`; `api/data/dns-resolvers.js`; rota `app.get('/api/dnsresolver')` em `backend-server.js:217` |
| Censorship check (`censorshipcheck`) | Rede | backend próprio → API externa (OONI: `api.ooni.io/api/v1/aggregation`); verificação de ponto de vista também usa Globalping no browser | `api/ooni-blocking.js`; `frontend/components/advanced-tools/CensorshipCheck.vue` |
| Service status (`servicestatus`) | Rede | backend próprio → API externa (poller de páginas de status de terceiros, ex.: status.claude.com, githubstatus.com) | `server/service-status-providers.js`; `frontend/components/advanced-tools/ServiceStatus.vue` (`/api/service-status`, `/api/service-status/detail`) |
| Browser info (`browserinfo`) | Rede | browser (APIs `navigator`; nenhum `fetch` nem `/api`) | `frontend/components/advanced-tools/BrowserInfo.vue` |
| Adblock test (`adblocktest`) | Rede | browser → externo (cliente chama `fetchWithTimeout` em ~40 hosts de analytics e anúncios: Google, Meta, Amplitude, Hotjar, Criteo etc.) | `frontend/components/advanced-tools/AdblockTest.vue`; `frontend/utils/features/adblock-test.js:60`; `frontend/data/adblock-probes.js` |
| Snapshots (`snapshots`) | Rede | browser (grava em `localStorage`); sincroniza com `/api/sync` só se houver conta | `frontend/composables/use-snapshot-recorder.js`; `frontend/composables/use-account-sync.js` |
| Whois (`whois`) | Lookup | backend próprio → API externa (RDAP do IANA e RIRs para IP/ASN; WHOIS porta 43 para domínios, com fallback RDAP) | `api/get-whois.js`; `server/rdap.js` (`data.iana.org/rdap/`); rota `/api/whois` em `backend-server.js:177` |
| ASN profile (`asn`) | Lookup | backend próprio → API externa (agrega asrank `api.asrank.caida.org`, RIPEstat e Cloudflare Radar, mais datasets locais CAIDA/PeeringDB); exige `cloudFlare` na config | `server/asn-profile.js`; `server/asrank.js`; `server/ripestat.js`; `api/asn-profile.js` |
| MAC checker (`macchecker`) | Lookup | backend próprio (sem API externa; base local IEEE OUI) | `api/mac-checker.js`; `server/datasets/oui-db.js` |
| IP calculator (`ipcalculator`) | Lookup | browser (cálculo local em `common/ip-math.js`; só importa `selectableIPs` do composable de Globalping, sem rede) | `frontend/components/advanced-tools/IpCalculator.vue:96` |
| Bulk lookup (`bulklookup`) | Lookup | backend próprio (sem API externa; fonte local em `server/bulk-lookup-sources.js`, base MaxMind local) | `api/bulk-lookup.js`; `server/bulk-lookup-sources.js` |
| Invisibility test (`invisibilitytest`) | Profundo | backend próprio → API externa (IPCheck.ing API; requer conta) | `api/invisibility-test.js`; `server/ipcheck-ing-api.js`; `frontend/components/advanced-tools/InvisibilityTest.vue` |
| Enhanced DNS leak test (`enhanceddnsleaktest`) | Profundo | backend próprio → API externa (proxy para IPCheck.ing; requer conta) | `api/dns-leak-test.js`; rota `/api/dnsleaktest/session/:token` |
| IP blocklist (`blocklist`) | Profundo | backend próprio → API externa (IPCheck.ing `/iphitlist`: DNSBL ao vivo e listas de ameaças; requer conta) | `api/ip-blocklist.js`; `frontend/components/advanced-tools/IpBlocklist.vue` |
| Persona check (`personacheck`) | Profundo | backend próprio → API externa (proxy para IPCheck.ing `POST /api/persona/evaluate`; requer conta) | `api/persona.js`; `frontend/components/advanced-tools/PersonaCheck.vue` |
| Security checklist (`securitychecklist`) | Referência | browser (checklist estático, sem `fetch` nem `/api`) | `frontend/components/advanced-tools/SecurityChecklist.vue` |
| Consulta IP: iplocate | Principal | backend próprio → API externa (`iplocate.io/api/lookup`) | `api/iplocate.js`; `frontend/data/ip-databases.js` (`/api/iplocate`) |
| Consulta IP: ip-api.com | Principal | backend próprio → API externa (`http://ip-api.com/json/`) | `api/ipapi-com.js` |
| Consulta IP: BigDataCloud | Principal | backend próprio → API externa (`api-bdc.net/data/ip-geolocation-full`) | `api/bigdatacloud.js` |
| Consulta IP: ipapi.is | Principal | backend próprio → API externa (`api.ipapi.is`) | `api/ipapi-is.js` |
| Consulta IP: IP2Location.io | Principal | backend próprio → API externa (`api.ip2location.io`) | `api/ip2location-io.js` |
| Consulta IP: IPCheck.ing | Principal | backend próprio → API externa (IPCheck.ing, com chave do sistema e headers do usuário) | `api/ipcheck-ing.js`; `server/ipcheck-ing-api.js` |
| Consulta IP: MaxMind GeoLite2 | Principal | backend próprio (sem API externa em tempo de consulta; MMDB local, atualizado a partir de `download.maxmind.com`) | `api/maxmind.js` → `server/datasets/maxmind-service.js`; `server/datasets/datasets.js` |
| ASN info (Cloudflare Radar, view `asn`) | Principal | backend próprio → API externa (`api.cloudflare.com/client/v4`) | `server/cf-radar.js`; `api/cf-radar.js`; `frontend/composables/use-asn-info.js` |
| ASN connectivity (grafo de trânsito) | Principal | backend próprio (sem API externa; CAIDA AS-Relationships local) | `api/asn-connectivity.js`; `server/as-relationships.js` |
| ASN history | Principal | backend próprio → API externa (RIPEstat, `stat.ripe.net/data`) | `api/asn-history.js`; `server/ripestat.js:59` |
| ASN connection quality / traffic shares / country traffic | Principal | backend próprio → API externa (Cloudflare Radar via `/api/cfradar`) | `frontend/components/ip-infos/AsnConnectionQuality.vue`; `frontend/components/ip-infos/CountryTrafficPanel.vue`; `server/cf-radar.js` |
| Mapa de localização | Principal | backend próprio → API externa (proxy para Google Static Maps, `maps.googleapis.com`) | `api/google-map.js`; `frontend/utils/ip/transform-ip-data.js:45` (`/api/map`) |
| Pulse: outages e hijacks BGP | Principal | backend próprio → API externa (Cloudflare Radar e páginas de status) | `frontend/components/widgets/PulseOutages.vue` (`/api/cfradar`, `/api/service-status`); `server/cf-radar.js` |
| Teste de velocidade | Principal | browser → externo (download e upload direto de `speed.cloudflare.com`, `__down`/`__up`, e `cdn-cgi/trace`) | `frontend/composables/use-speedtest.js:162-166` |
| Teste WebRTC | Principal | browser → externo (RTCPeerConnection com servidores STUN públicos, ex.: `stun.l.google.com:19302`, `stun.cloudflare.com`) | `frontend/components/WebRtcTest.vue:158,290` |
| Teste de vazamento DNS (básico) | Principal | browser → externo (requisições direto a bash.ws, browserleaks, every1dns, fastly, ip-api.com, ipleak, myipstack, surfshark) | `frontend/utils/dnsleaks/*.js`; `frontend/components/DnsLeaksTest.vue` |
| Teste de conectividade | Principal | browser → externo (`fetch` `no-cors` direto a sites listados, padrão ou importados pelo usuário) | `frontend/components/ConnectivityTest.vue:381`; `frontend/data/connectivity-defaults.js` |
| Compartilhar relatório (criar `/r/:id`) | Principal | backend próprio → API externa (grava em Cloudflare Workers KV pela API REST da Cloudflare) | `api/share-report.js`; `frontend/composables/use-report-share.js:21`; `POST /api/report` |
| Página do relatório (`/r/:id`) | Principal | backend próprio → API externa (lê Cloudflare KV) | `api/report`; `frontend/components/report/ReportPage.vue` |
| Captura de tela / exportar PNG | Principal | browser (`html-to-image`, import dinâmico) | `frontend/composables/use-screenshot.js:160` |
| Conquistas | Principal | browser (motor local `use-achievement-engine.js`); sincroniza com `/api/achievements` para conta | `frontend/composables/use-achievement-engine.js`; `api/achievements.js` |
| Conta, uso e sincronização de preferências | Principal | backend próprio (sem API externa; armazenamento próprio em `/api/sync`, `/api/usage`) | `api/sync.js`; `api/sync-settings.js`; `api/usage.js` |
| Estrelas do GitHub (menu) | Principal | backend próprio → API externa (`api.github.com/repos/...`) | `api/github-stars.js`; `frontend/components/Nav.vue` |
| Configurações e feature flags | Principal | backend próprio (sem API externa) | `api/configs.js`; `frontend/utils/tool-availability.js` (`/api/configs`) |
| Busca e assistente de documentação | Principal | browser (índice local a partir do relatório; sem `fetch`) | `frontend/components/widgets/DocsSearch.vue`; `frontend/utils/report/report-export.js` |
| Temas, festival, PWA, preferências e atalhos | Principal | browser (`localStorage`; sem rede própria) | `frontend/components/festival/`; `frontend/utils/pwa.js`; `frontend/utils/preferences-schema.js` |

**Observação:** telemetria (Sentry via `/api/monitoring` e PostHog) e login (Firebase/Google, `server/sign-in-token.js`) existem, mas não são ferramentas do usuário e não foram contados.
