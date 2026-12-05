# Telas próprias para BentoPDF e OmniTools

Status: layout aprovado pelo Owner em conversa (05/12/2026), com esboço interativo; idiomas pt + en decididos. Documento aguardando aprovação.

Esboços e pesquisa (nesta pasta, `telas-proprias/`):
- `esboco-comprimir-pdf.html`: o layout aprovado, aplicado ao Comprimir PDF. Abra no navegador e use a barra "Simular" no topo.
- `esboco-modelos.html`: os 7 modelos de tela lado a lado.
- `classificacao.md`: as 179 ferramentas, cada uma com modelo, origem da lógica, dependências pesadas e esforço (S/M/L).
- `problemas-design.md`: 46 problemas de tela (14 P1, 23 P2, 9 P3) com o comportamento proposto para cada um.

## Por que

O Virki é um **agregador**, não um índice. Quem chega deve ver "as ferramentas do Virki", com um visual só, feitas para pessoas comuns. Hoje 179 ferramentas (112 do BentoPDF, 67 do OmniTools) abrem as telas originais desses projetos dentro do portal, com outro visual, outra fonte e outro jeito de usar. Quem se interessa por quem fez acha o crédito e o código, mas discretamente.

## Objetivos

- As 179 ferramentas viram ferramentas nativas do Virki, montadas a partir de **7 modelos de tela** (mesma estrutura, configuração diferente). 6 ferramentas complexas ganham tela própria.
- O layout de página de ferramenta (topo com Voltar, barra lateral recolhida, rodapé com os botões de código) vale para **todas** as ferramentas do portal, inclusive as 485 que já existem.
- Atualizar o BentoPDF ou o OmniTools nunca quebra o Virki sem aviso.
- Créditos claros para BentoPDF e OmniTools, e o Virki passa a ser AGPL-3.0.

## Fora do escopo

- Mudar o que cada ferramenta faz. As opções e os resultados são os dos originais; só a tela muda.
- CyberChef e Whisper (continuam como sub-apps por enquanto).
- Ferramentas novas que não existam no BentoPDF, no OmniTools ou no Virki.

## Antiobjetivos (falhou mesmo que funcione)

- Qualquer tela, fonte ou componente do original aparecendo para o usuário.
- Componente com cara de HTML cru (select, checkbox ou range padrão do navegador).
- Animação exagerada. O tom é suave e sofisticado, com um toque leve de humor só em detalhes (o ícone da ferramenta).
- Estado da tela que dependa de animação terminar. Animação é enfeite; o estado muda por clique ou relógio.
- Erro técnico em inglês mostrado para pessoa comum.

## Restrições

- Tudo roda no navegador; nada é enviado. Os motores WebAssembly são servidos pelo próprio Virki, nunca por CDN.
- Stack atual: Vue 3, Vite, Naive UI (com o tema do Virki), tokens `--vk-*`, ícones Tabler.
- Licença: o código do BentoPDF é AGPL-3.0 (inclui o motor Hyper Compress). Ao copiar código dele, o Virki inteiro passa a AGPL-3.0, que é compatível com a GPL-3.0 do it-tools. OmniTools é MIT: manter o aviso de copyright nos arquivos copiados.
- Baixar (PR 21): as ferramentas novas entram no manifesto de download como as nativas. As que usam `.wasm` ficam só com a opção offline.

## Abordagens consideradas

1. **Repintar os sub-apps** (patches de CSS nos containers): rápido, mas o layout e o fluxo continuam sendo os do original, e cada atualização do original pode quebrar os patches. Descartada: não deixa de ser "o site de outro dentro do meu".
2. **Uma tela Vue feita à mão para cada uma das 179**: visual 100% nosso, mas manutenção enorme e muita repetição.
3. **Ferramentas nativas montadas a partir de poucos modelos de tela** (escolhida pelo Owner): cada ferramenta vira configuração (nome, opções, textos) mais uma função de lógica. O Owner comparou a um botão de design system: a estrutura é sempre a mesma, só mudam cor e detalhes.

## Os 7 modelos

| Modelo | Estrutura | Ferramentas |
|---|---|---|
| 1. Texto | texto entra → opções → texto sai (copiar/baixar). Geradores sem entrada escondem a caixa de entrada. | 42 |
| 2. Arquivos → resultado | área de arrastar, lista de arquivos, opções, processar, resultado por arquivo. Segundo arquivo nomeado opcional (ex.: vídeo + áudio). | 87 |
| 3. Juntar em ordem | lista que se arrasta para ordenar, sai um arquivo. | 13 |
| 4. Páginas | miniaturas do PDF: selecionar, arrastar, girar, apagar; campo de intervalo de páginas sincronizado com a seleção. | 9 |
| 5. Visual | prévia grande com efeito ao vivo ou sobreposição (recorte, posição, conta-gotas), ajustes ao lado. | 10 |
| 6. Ver e editar dados | arquivo entra, tabela/árvore para ver e editar, salvar. | 8 |
| 7. Visualizador | documento aberto com barra de ferramentas lateral (editar, assinar, carimbar, preencher). | 4 |

Telas próprias (fora dos modelos): construtor de fluxo de PDF, multi-ferramenta de PDF, editor de marcadores, criador de formulário, comparar PDFs, editor de imagem do OmniTools.

Controles de opção que os modelos precisam suportar: texto, área de texto, número (com unidade), seleção, grupo de botões (segmentado), interruptor, caixa de marcar, faixa (slider), cor, intervalo de páginas, segundo arquivo, tempo (início/fim), data e hora, retângulo sobre prévia, lista editável de linhas, senha.

## Página de ferramenta (vale para todas)

Referência: `esboco-comprimir-pdf.html`.

- **Topo:** botão "← Voltar" e o caminho ("PDF / Comprimir PDF").
- **Barra lateral:** recolhida por padrão nas páginas de ferramenta, só ícones Tabler. Ao abrir, fica **por cima** do conteúdo (não empurra) e fecha clicando fora ou com Esc. Em telas de até 640 px vira uma barra embaixo. No pé da barra, ⚙ Preferências.
- **Cabeçalho da ferramenta:** ícone colorido, título, descrição curta em português simples.
- **Conteúdo:** um painel centralizado (largura máxima 960 px) com o modelo.
- **Rodapé:** botões "Código original" (ícone GitHub) e "Código do Virki", no canto inferior direito da página, sem linha divisória e sem ficar fixos na tela. Sem o texto "Baseado em". Ferramentas que já são do it-tools apontam para o it-tools.
- **Fonte:** Sora como padrão do portal inteiro (troca a Inter), empacotada localmente.

## Comportamentos comuns dos modelos

Todos vistos e aprovados no esboço:

- **Opções:** o básico aparece direto; o resto fica em **"Avançado"**, fechado, com a contagem real de ajustes e os ajustes agrupados em cartões de altura igual. Ao abrir, a tela rola até as opções (padrão, configurável).
- **Texto que explica cada escolha:** cada nível ou opção principal tem uma linha dizendo o efeito ("Forte: o menor arquivo possível. As imagens podem perder bastante qualidade.", em laranja quando há perda). Trocar a opção troca só esse texto, sem mexer no resto da tela.
- **Estimativa** do resultado antes de processar, quando o motor permitir.
- **Download:** um arquivo → "Baixar <tipo>" direto. Dois ou mais → "Baixar todos" (arquivos separados), botão de baixar em cada linha e "Baixar em .zip" como botão secundário. Acima de uns 5 arquivos, o .zip vira a sugestão principal (navegadores bloqueiam muitos downloads seguidos).
- **Excluir:** a linha se desfaz em partículas da esquerda para a direita (estilo do app da Xiaomi, cerca de 1,6 s). O arquivo sai da lista na hora; só a animação continua.
- **Desfazer:** cada exclusão abre um aviso no canto inferior esquerdo com anel e número contando 5 segundos e "Desfazer". Avisos empilham (o mais recente em cima), pausam com o mouse em cima, e o desfazer devolve cada item à posição original. Ctrl+Z desfaz o último.
- **Durante o processamento:** barra de progresso por arquivo, botão vira "Cancelar", não dá para excluir arquivo em andamento. Cancelar mantém os que já terminaram.
- **Mudou opção depois de processar:** os resultados ficam apagados e aparece "Opções mudaram · Comprimir de novo".
- **Arquivos com problema** mostram uma caixa "O que aconteceu / O que fazer" em português comum:
  - protegido por senha: campo de senha na própria linha, "senha incorreta" com orientação, os outros arquivos seguem;
  - resultado ficaria maior: mantém o original e explica;
  - arquivo danificado: explica, sugere a ferramenta certa (ex.: "Abrir em Reparar PDF") e oferece "Copiar detalhes técnicos".
- **Tela vazia:** área de arrastar maior, botão principal desativado com "Adicione um PDF para começar".
- **Arquivo do tipo errado:** recusado com aviso, sem quebrar a lista.
- **Animações:** entrada "Suave" (sobe 10 px e aparece em sequência, cerca de meio segundo; o ícone faz um aceno). Menus, "Avançado", painel e barra lateral animam ao abrir **e ao fechar**. Uma curva de movimento só para o site inteiro.
- **Acessibilidade:** tudo usável por teclado (grupos de botões com setas, seleções como lista, "Avançado" com estado aberto/fechado), avisos lidos pelo leitor de tela, link "Ir para o conteúdo", respeita "reduzir movimento" do sistema.

## Preferências (⚙ no pé da barra lateral)

Painel que abre pela direita, salvo no navegador e aplicado antes da animação de entrada:

- **Fonte:** 25 opções, cada uma escrita na própria letra (Sora padrão, Satoshi, Inter, Arial, fonte do sistema, Geist, Manrope, Outfit, Plus Jakarta Sans, DM Sans, Poppins, Nunito, Lexend, Space Grotesk, General Sans, IBM Plex Sans, Work Sans, Rubik, Montserrat, Raleway, Figtree, Onest, Atkinson Hyperlegible, Comic Neue, Lora). Só a fonte escolhida é baixada, e de arquivos do próprio Virki.
- **Tamanho do texto:** Pequeno, Normal, Grande.
- **Animações:** Completas, Reduzidas (sem entrada nem partículas), Desligadas.
- **Ao abrir "Avançado":** rolar até as opções (padrão) ou ficar no lugar.
- **Restaurar padrão.**

## Problemas P1 que entram no design

Detalhes em `problemas-design.md`. Todos os modelos tratam:

1. Primeiro uso de motor pesado (LibreOffice 75 MB, pymupdf, ffmpeg): mostrar o tamanho, progresso real e Cancelar; guardar em cache depois.
2. Arquivo grande demais: limite por ferramenta, checado antes de começar, processamento em Worker.
3. Fechar a aba no meio: perguntar antes; lembrar as opções (não os arquivos).
4. Falha parcial num lote: estado por linha, "Tentar de novo", contagem "197 de 200".
5. Erro do motor: traduzido para português simples, detalhes técnicos atrás de "Copiar detalhes técnicos".
6. Cancelar de verdade: um Worker por motor, encerrado no Cancelar.
7. Muitos arquivos: fila com limite, lista virtualizada, miniaturas sob demanda, "37 de 200".
8. Muitos downloads: .zip sugerido acima de ~5 arquivos; no celular, compartilhar do sistema.
9. Tipo errado ou misturado: checar o conteúdo do arquivo (não só a extensão), recusar na linha e sugerir a ferramenta certa.
10. Privacidade visível: selo "Processado no seu aparelho".
11. Acessibilidade completa (ver acima).
12. Celular: alvos de toque de 44 px, ações da linha sempre visíveis, barra lateral embaixo.
13. Navegador sem um recurso necessário (ex.: SharedArrayBuffer): avisar ao abrir a ferramenta e desativar o botão principal.
14. Prévia do resultado antes de baixar, com antes/depois quando fizer sentido.

P2 e P3 ficam como lista para depois.

## Idiomas

Decisão do Owner: **português e inglês**. Todo texto das ferramentas novas e dos modelos (títulos, descrições, opções, dicas de cada opção, "O que aconteceu / O que fazer", avisos) fica nos arquivos de tradução `app/locales/pt.yml` e `app/locales/en.yml`, nunca escrito direto no código. Os outros 20 idiomas herdados do it-tools caem no inglês quando faltar texto. O português é o texto de referência; o inglês é tradução fiel no mesmo tom simples.

## Não quebrar quando o original atualizar

- A lógica de cada ferramenta é **copiada** para o repositório do Virki numa versão fixa (o commit que o Dockerfile já usa), com o aviso de licença no topo do arquivo. Atualizar vira uma decisão explícita, não acontece sozinho.
- Cada ferramenta tem teste da sua lógica. Os testes do OmniTools (`*.service.test.ts`) vêm junto.
- Motores e bibliotecas pesadas ficam atrás de carregadores compartilhados (um por motor: pymupdf, ghostscript, cpdf, qpdf, libreoffice, tesseract, ffmpeg). Se um motor mudar, o ajuste é num lugar só.
- No BentoPDF a lógica está misturada com a tela em ~75% das ferramentas: nessas, reescrevemos a rotina (20–60 linhas sobre pdf-lib, pdfjs e os motores) em vez de copiar a página.

## Ordem de entrega

1. **Base:** layout de página de ferramenta para o portal inteiro (topo, barra lateral recolhida, rodapé com código, Sora, preferências, animações), componentes do Naive UI com o tema do Virki, e os 7 modelos com os comportamentos comuns.
2. **Leva OmniTools:** as 67 (menos as que já existem no Virki, ver "Virki overlap" em `classificacao.md`, que viram redirecionamento para a nativa). Ao fim, o container `omnitools` sai.
3. **Leva PDF:** as 112 do BentoPDF nos modelos. Ao fim, o container `bentopdf` sai.
4. **Telas próprias:** as 6 complexas. Até lá, elas continuam abrindo o original.

Cada leva é uma PR própria, com revisão e rodadas de correção até voltar limpa.

## Créditos e licença

- Botões "Código original" e "Código do Virki" em todas as ferramentas.
- Página "Sobre" com BentoPDF, OmniTools e it-tools, links e licenças.
- Arquivo `LICENSE` do Virki passa a AGPL-3.0 na primeira PR que copiar código do BentoPDF, com nota explicando a origem de cada parte.

## Decisões minhas (o Owner pode corrigir)

- Na home e nas páginas de categoria a barra lateral continua aberta como hoje; recolhida só nas páginas de ferramenta. O estado recolhido/aberto escolhido pela pessoa fica salvo.
- Ferramentas do OmniTools que já existem no Virki não ganham versão duplicada: o link antigo leva para a nativa.
- Os avisos de desfazer ficam no canto inferior esquerdo para não cobrir os botões de ação nem os de código.
- O contador do desfazer conta tempo real (5 s), pausa só com o mouse em cima.
- **Containers:** `omnitools` e `bentopdf` só saem quando todas as ferramentas que dependem deles tiverem tela do Virki, incluindo as telas próprias da leva 4. As levas 2 e 3 trocam o menu para as telas novas; a remoção dos containers vai para o fim da leva 4.
- **Modelo 7 (Visualizador):** usa as bibliotecas de visualização (pdf.js / pdfium) por dentro de uma tela do Virki, com barra de ferramentas e cores nossas. Nenhuma página do BentoPDF é carregada.
- **Ferramentas repetidas** (Virki já tem algo parecido): fica uma só, montada no modelo, usando o motor mais completo dos dois (ex.: Comprimir PDF usa o Hyper Compress do BentoPDF). O caminho antigo redireciona para ela. Quando a parecida é só parcial (ex.: `tsv-to-json` × `csv-to-json`), as duas ficam.
- **Motores WebAssembly:** baixados numa etapa do build Docker (como o BentoPDF já faz hoje em `/pdf/wasm/`), com versão e hash fixos, servidos pelo portal. Não entram no git.
- **Botão "Código do Virki":** aponta para a pasta da ferramenta no repositório público `github.com/bielxdh3/VirkiOS`. O "Código original" aponta para a pasta da ferramenta no commit fixo do original.
- **Onde vale o layout novo:** em todas as ferramentas nativas (as 485 de hoje e as novas). CyberChef e Whisper continuam como estão até ganharem tela.
- **Conferir que o resultado é o mesmo do original:** cada ferramenta tem testes da lógica com arquivos de exemplo, conferindo propriedades do resultado (páginas, tamanho menor, texto extraído, etc.). Ao fim de cada leva, o Owner confere à mão as ferramentas que ele escolher.

## Fica para quem construir

- Como cada ferramenta declara sua configuração (formato do arquivo de configuração, nomes de campos).
- Como os 7 modelos se organizam em componentes Vue.
- Valores exatos de limite de tamanho por ferramenta, medidos com os motores reais.
- Textos finais de cada ferramenta (descrição, explicação de opções, erros), seguindo o tom do esboço.
