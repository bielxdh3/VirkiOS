# Design do Virki OS: direção Console

Status: proposta, aguardando aprovação do Owner.
Referência visual: canvas https://claude.ai/artifact/BLzcoHfHnXDEQbB1bxSnR6 (proposta A).

## Princípio

A interface é 100% nossa. Dos projetos de origem (it-tools, BentoPDF, OmniTools, CyberChef, whisper.cpp) usamos só os motores e bibliotecas; nenhuma tela deles aparece para o usuário.

## Layout

- **Barra lateral fixa (248 px):** logo, "Tudo", categorias com ícone, cor e contagem. A categoria aberta mostra as subcategorias logo abaixo. No rodapé, o aviso "Tudo roda no seu navegador".
- **Área principal:** título "O que você quer fazer hoje?", barra de comando (Ctrl K) com resultados ao vivo, depois "Recentes" agrupados por categoria e uma linha de atalhos.
- Abaixo de 900 px a barra lateral vira gaveta; a barra de comando continua no topo.

## Cores

| Uso | Cor |
|---|---|
| Fundo | #0E0F14 |
| Barra lateral | #121319 |
| Superfície (cards, campos) | #16181F |
| Superfície ativa | #1D2029 |
| Borda | #23262E |
| Texto | #E8EAED |
| Texto secundário | #9AA0AA |
| Destaque da marca | #4FA8FF |

Cada categoria tem uma cor só, usada no ícone, no fundo do ícone (16% de opacidade) e no grupo de recentes:

| Categoria | Cor |
|---|---|
| PDF | #FF6B5E |
| Vídeo e áudio | #B48CFF |
| Imagem | #FF9F5A |
| Texto | #FFB547 |
| Dev e dados | #7CE38B |
| Cripto | #FF7AB6 |
| Rede | #3DD6D0 |
| IA local | #F5D04C |
| Calculadoras e conversores | #9AA0AA |

Azul é só da marca: nenhuma categoria usa azul. Tema claro fica para depois.

## Tipografia

- Inter para interface (14 px base, títulos 600/700).
- JetBrains Mono para contagens, atalhos, entradas de comando e saídas de texto.
- Fontes servidas localmente, sem Google Fonts (o portal funciona offline).

## Componentes

- Item da barra lateral (ícone 26 px, nome, contagem) e subitem.
- Barra de comando com lista de resultados (ícone da categoria, nome, "Categoria · Subcategoria · descrição", tecla Enter no item ativo).
- Card de ferramenta (ícone 30 px, nome, subcategoria).
- Grupo de recentes (fundo e borda na cor da categoria).
- Tecla (chip de atalho), botão primário (azul), botão secundário (borda), campo, área de soltar arquivo, barra de progresso, aviso.
- Ícones: traço de 2 px, 24×24, um conjunto único para o portal todo.

## Tela de ferramenta (modelo único)

Quase todas as cerca de 640 ferramentas usam a mesma tela:

1. **Cabeçalho:** ícone, nome, "Categoria · Subcategoria", botão de favoritar.
2. **Entrada:** área de soltar arquivo ou campo de texto.
3. **Opções:** controles simples ao lado (desktop) ou abaixo (celular).
4. **Resultado:** prévia, botão de baixar ou copiar, "usar em outra ferramenta".

Telas próprias só para ferramentas que não cabem nesse modelo: editor de PDF, cortar vídeo, transcrição (Whisper) e CyberChef (receitas).

## Dados do menu

A classificação fica em `app/src/virki/taxonomy.ts`, que traduz a categoria original de cada ferramenta (e o caminho, no caso dos PDFs) para a nossa categoria e subcategoria; os arquivos das ferramentas do upstream não são alterados.

## Fora deste documento

- Tema claro.
- Refinos visuais futuros combinados com o Owner.
- A ordem de migração das ferramentas, que fica no plano de implementação.
