# Baixar ferramentas

Status: aprovado pelo Owner em conversa (05/12/2026): botões "Baixar" por ferramenta, subcategoria e categoria, e "Baixar todas as ferramentas" na home. Quem baixa escolhe entre dois jeitos.

## O que a pessoa vê

- No rodapé da página da ferramenta: **Baixar <nome da ferramenta>**.
- No rodapé da página de categoria e de subcategoria: **Baixar <nome> (N ferramentas)**.
- No rodapé da home: **Baixar todas as ferramentas (N)**.
- Ao clicar, um diálogo com duas opções e o tamanho estimado de cada uma:
  1. **Usar offline neste navegador**: guarda os arquivos no cache do navegador; depois a ferramenta abre sem internet no mesmo endereço. Mostra progresso e, no fim, "Disponível offline".
  2. **Baixar arquivo**: uma ferramenta vira um `.html` que abre sozinho (duplo clique, sem portal, sem internet). Mais de uma vira um `.zip` com um `.html` por ferramenta e um núcleo compartilhado.
- Ferramentas que não podem virar arquivo mostram a opção 2 desativada com o motivo ("precisa do portal: usa WebAssembly/arquivos grandes"). Ferramentas dos sub-apps (BentoPDF, OmniTools, Whisper) ficam sem as duas opções até ganharem tela própria; o botão explica isso.

## Como funciona

- No build, um plugin do Vite grava `virki-download.json`: para cada ferramenta nativa, a lista de arquivos de que ela precisa (o fechamento dos chunks JS do componente, o CSS e os assets), o tamanho de cada um e se ela é "empacotável" (sem `.wasm` nem outros binários carregados por URL). Também grava os arquivos do núcleo (entrada do app).
- **Offline**: busca essa lista e guarda nos caches que o service worker já usa (`app-chunks`, `app-wasm`), mais o shell. Uma lista em `localStorage` (`virkiOffline`) lembra o que foi salvo.
- **Arquivo**: no navegador, sem servidor. Busca os arquivos, reescreve os imports entre chunks para nomes sem caminho (`vk:<arquivo>`), monta um import map com cada chunk em URL de dados e embute o CSS (fontes como data URI). O app abre em modo `standalone`: histórico por hash, já na ferramenta, sem barra lateral, sem service worker. Para o `.zip`, o núcleo vai num `virki-core.js` (script clássico, funciona via `file://`) que registra os módulos e injeta o import map; cada `.html` carrega o núcleo e os chunks da sua ferramenta.
- Zip com `fflate` (já é dependência).

## Fora do escopo agora

- Sub-apps (entram quando forem reescritos como ferramentas nativas).
- Atualizar automaticamente o que foi salvo offline quando sai versão nova (o cache segue as regras atuais do service worker).
