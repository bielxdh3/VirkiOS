# Virtual screen reader transcripts

`@guidepup/virtual-screen-reader` in jsdom, made-up test tool, Portuguese. Regenerate with `VITE_VK_TRANSCRIPT=1 pnpm exec vitest run src/virki/templates/a11y.test.ts --disableConsoleIntercept`.

## Texto

Announced on a successful run:

```text
polite: Processamento iniciado.
polite: Resultado pronto.
```

Announced on a failure:

```text
polite: 
assertive: O que aconteceu: o arquivo está quebrado. O que fazer: baixe de novo.
polite: 
assertive: O que aconteceu: o arquivo está quebrado. O que fazer: baixe de novo.
```

Whole page, top to bottom (after the result):

```text
document
main
heading, Ferramenta falsa, level 1
paragraph
Só para teste.
Processado no seu aparelho
end of paragraph
Texto de entrada
textbox, Texto de entrada, placeholder Digite aqui
Digite aqui
Nível
radiogroup, Nível
radio, Leve, checked, position 1, set size 2
radio, Forte, not checked, position 2, set size 2
end of radiogroup, Nível
button, Processar
Processar
end of button, Processar
not busy
Resultado
textbox, Resultado, read only
button, Copiar
Copiar
end of button, Copiar
button, Baixar .txt
Baixar .txt
end of button, Baixar .txt
end, not busy
status
Resultado pronto.
end of status
alert
end of main
end of document
```

## Arquivos

Announced on a successful run:

```text
polite: Processamento iniciado.
polite: Resultado pronto.
```

Announced on a failure:

```text
polite: Processamento iniciado.
polite: 1 arquivo não pôde ser lido
assertive: O que aconteceu: o arquivo está quebrado. O que fazer: baixe de novo.
```

Whole page, top to bottom (after the result):

```text
document
main
heading, Ferramenta falsa, level 1
paragraph
Só para teste.
Processado no seu aparelho
end of paragraph
button, Arraste arquivos aqui ou escolha arquivos
Arraste arquivos aqui ou
escolha arquivos
end of button, Arraste arquivos aqui ou escolha arquivos
list, Arquivos
listitem, level 1, position 1, set size 1
a.pdf
1 KB →
1 KB
−90%
button, Baixar a.pdf, Baixar este arquivo
button, Remover a.pdf, Remover
end of listitem, level 1, position 1, set size 1
end of list, Arquivos
Nível
radiogroup, Nível
radio, Leve, checked, position 1, set size 2
radio, Forte, not checked, position 2, set size 2
end of radiogroup, Nível
button, Baixar PDF
Baixar PDF
end of button, Baixar PDF
status
Resultado pronto.
end of status
alert
end of main
end of document
```

## Juntar

Announced on a successful run:

```text
polite: Processamento iniciado.
polite: Resultado pronto.
```

Announced on a failure:

```text
polite: 
polite: 
assertive: O que aconteceu: o arquivo está quebrado. O que fazer: baixe de novo.
```

Whole page, top to bottom (before the run):

```text
document
main
heading, Ferramenta falsa, level 1
paragraph
Só para teste.
Processado no seu aparelho
end of paragraph
button, Arraste arquivos aqui ou escolha arquivos
Arraste arquivos aqui ou
escolha arquivos
end of button, Arraste arquivos aqui ou escolha arquivos
list, Arquivos na ordem em que serão juntados
listitem, level 1, position 1, set size 2
button, a.pdf, posição 1 de 2. Alt com seta para cima ou para baixo muda a ordem., Arraste para mudar a ordem
a.pdf
1 KB
button, Subir a.pdf, disabled
button, Descer a.pdf
button, Remover a.pdf, Remover
end of listitem, level 1, position 1, set size 2
listitem, level 1, position 2, set size 2
button, b.pdf, posição 2 de 2. Alt com seta para cima ou para baixo muda a ordem., Arraste para mudar a ordem
b.pdf
1 KB
button, Subir b.pdf
button, Descer b.pdf, disabled
button, Remover b.pdf, Remover
end of listitem, level 1, position 2, set size 2
end of list, Arquivos na ordem em que serão juntados
Nível
radiogroup, Nível
radio, Leve, checked, position 1, set size 2
radio, Forte, not checked, position 2, set size 2
end of radiogroup, Nível
button, Processar
Processar
end of button, Processar
status
alert
end of main
end of document
```

## Páginas

Announced on a successful run:

```text
polite: Processamento iniciado.
polite: Resultado pronto.
```

Announced on a failure:

```text
polite: 
polite: 
assertive: O que aconteceu: o arquivo está quebrado. O que fazer: baixe de novo.
```

Whole page, top to bottom (before the run):

```text
document
main
heading, Ferramenta falsa, level 1
paragraph
Só para teste.
Processado no seu aparelho
end of paragraph
button, Arraste arquivos aqui ou escolha arquivos
Arraste arquivos aqui ou
escolha arquivos
end of button, Arraste arquivos aqui ou escolha arquivos
Páginas selecionadas
textbox, Páginas selecionadas, placeholder Ex.: 1-3,5
Ex.: 1-3,5
0 de 2 páginas selecionadas. Escreva intervalos como 1-3,5 ou clique nas páginas.
list, Páginas do documento
listitem, level 1, position 1, set size 2
button, Selecionar a página 1, not pressed
1
end of button, Selecionar a página 1, not pressed
button, Mover a página 1 para antes, disabled
button, Girar a página 1
button, Apagar a página 1
button, Mover a página 1 para depois
end of listitem, level 1, position 1, set size 2
listitem, level 1, position 2, set size 2
button, Selecionar a página 2, not pressed
2
end of button, Selecionar a página 2, not pressed
button, Mover a página 2 para antes
button, Girar a página 2
button, Apagar a página 2
button, Mover a página 2 para depois, disabled
end of listitem, level 1, position 2, set size 2
end of list, Páginas do documento
Nível
radiogroup, Nível
radio, Leve, checked, position 1, set size 2
radio, Forte, not checked, position 2, set size 2
end of radiogroup, Nível
button, Processar
Processar
end of button, Processar
status
alert
end of main
end of document
```

## Visual

Announced on a successful run:

```text
polite: Processamento iniciado.
polite: Resultado pronto.
```

Announced on a failure:

```text
polite: 
polite: 
assertive: O que aconteceu: o arquivo está quebrado. O que fazer: baixe de novo.
```

Whole page, top to bottom (before the run):

```text
document
main
heading, Ferramenta falsa, level 1
paragraph
Só para teste.
Processado no seu aparelho
end of paragraph
button, Arraste arquivos aqui ou escolha arquivos
Arraste arquivos aqui ou
escolha arquivos
end of button, Arraste arquivos aqui ou escolha arquivos
image, Imagem original a.png
Nível
radiogroup, Nível
radio, Leve, checked, position 1, set size 2
radio, Forte, not checked, position 2, set size 2
end of radiogroup, Nível
button, Processar
Processar
end of button, Processar
status
alert
end of main
end of document
```

## Dados

Announced on a successful run:

```text
polite: Processamento iniciado.
polite: Resultado pronto.
```

Announced on a failure:

```text
polite: 
polite: 
assertive: O que aconteceu: o arquivo está quebrado. O que fazer: baixe de novo.
```

Whole page, top to bottom (before the run):

```text
document
main
heading, Ferramenta falsa, level 1
paragraph
Só para teste.
Processado no seu aparelho
end of paragraph
button, Arraste arquivos aqui ou escolha arquivos
Arraste arquivos aqui ou
escolha arquivos
end of button, Arraste arquivos aqui ou escolha arquivos
Tabela de dados
table
rowgroup
row, nome
columnheader, nome, column span 1, row span 1
nome
end of columnheader, nome, column span 1, row span 1
end of row, nome
end of rowgroup
end of table
table
rowgroup
row, ana
cell, ana, column span 1, row span 1
button, Editar nome, linha 1: ana
ana
end of button, Editar nome, linha 1: ana
end of cell, ana, column span 1, row span 1
end of row, ana
end of rowgroup
end of table
graphics-document
1
graphics-document
end, Tabela de dados
Nível
radiogroup, Nível
radio, Leve, checked, position 1, set size 2
radio, Forte, not checked, position 2, set size 2
end of radiogroup, Nível
button, Processar
Processar
end of button, Processar
status
alert
end of main
end of document
```

## Visualizador

Announced on a successful run:

```text
polite: Resultado pronto.
polite: Resultado pronto.
```

Announced on a failure:

```text
assertive: O que aconteceu: este botão não conseguiu fazer o que devia. O que fazer: tente de novo. Se continuar, o arquivo pode estar com problema; o resto do visualizador segue funcionando.
```

Whole page, top to bottom (after the result):

```text
document
main
heading, Ferramenta falsa, level 1
paragraph
Só para teste.
Processado no seu aparelho
end of paragraph
button, Arraste arquivos aqui ou escolha arquivos
Arraste arquivos aqui ou
escolha arquivos
end of button, Arraste arquivos aqui ou escolha arquivos
toolbar, Barra de ferramentas do visualizador, orientated horizontally
button, Diminuir
100%
button, Aumentar
button, Girar páginas
2 páginas
end of toolbar, Barra de ferramentas do visualizador, orientated horizontally
document
image, Página 1
image, Página 2
end of document
```
