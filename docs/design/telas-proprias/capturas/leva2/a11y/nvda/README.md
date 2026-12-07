# Real screen reader check (NVDA)

NVDA 2026.3.2 (portable, speech log at input/output level) with Microsoft Edge on Windows 11, UI in Portuguese, against the Vite dev server. Run on 2026-12-07.

## How it was driven

- Keys were sent through Edge's remote debugging port to a visible, foreground window. NVDA follows the real focus and live regions, but it does not see the key presses, so **browse mode commands (arrows, H, T) were not exercised**.
- Enter on the drop zone opens the file chooser; the sample file was handed to it directly, so the Windows file dialog is not part of the recording.
- A few jumps back (to the drop zone or the run button, before the error case) were made by script. Each one is marked in the transcript.
- Only `split-text` is a real tool with a select. The other six templates have no real tool yet, so their demo tools in the development gallery (`/vk-modelos`) were used. Their option is a radio group, and the Data and Viewer demos have no option.

## Results per tool

| Transcript | Labels | Select or option (role and value) | Run button | Result ready | Error alert |
|---|---|---|---|---|---|
| [Text, split-text](texto-split-text.txt) | every field, with its hint | "Como dividir, caixa de combinação, Por um símbolo, recolhido"; options with position "2 de 4" | "Dividir, botão", then "Dividir de novo" | "Resultado pronto." | "O que aconteceu: O texto é menor que o número de partes. O que fazer: …" |
| [Files](arquivos-vk-galeria-arquivos.txt) | drop zone, file added, file list, checkbox, slider | "Nível, grupo"; "Forte, botão de opção, marcado, 2 de 2"; advanced "recolhido/expandido" | "Comprimir, botão" | "Processamento iniciado." then "Resultado pronto." | "Resultado pronto. 1 arquivo não pôde ser lido" and the explanation |
| [Merge](juntar-vk-galeria-juntar.txt) | ordered list with positions, up/down/remove per file | same radio group | "Juntar, botão" | same | explanation of the damaged file |
| [Pages](paginas-vk-galeria-paginas.txt) | range field, page list, toggle buttons per page | same radio group; page "pressionado" | "Aplicar, botão" | same | explanation |
| [Visual](visual-vk-galeria-visual.txt) | crop area with its position, new position on each arrow | same radio group | "Recortar, botão" | same | explanation |
| [Data](dados-vk-galeria-dados.txt) | table size, each cell as "Editar column, linha n: value" | no option | "Salvar alterações, botão" | same | explanation |
| [Viewer](visualizador-vk-galeria-visualizador.txt) | toolbar, zoom value, mode toggle | no option | no run button (opens by itself) | on opening the file | explanation of the damaged file |

## Gaps found and fixed (tests in `app/src/virki/templates/a11y-nvda.test.ts`)

First pass:

- option hints were read on opening and did not describe their field;
- an added file was not announced;
- the advanced button and the favourite heart had unclear names.

Second pass:

| Gap | Cause | Fix |
|---|---|---|
| Choosing the same file(s) again said nothing | the live text was cleared and refilled within one redraw | a repeated message really changes |
| Removing a file or page said only "Desfazer" | the notice region ignored added text (`aria-relevant="additions"`) | default relevance |
| Notice text and button read as one word | nothing between them | a screen-reader-only space |
| Focus fell to the page after removing a file or page | the focused button left with its row | focus goes to the same button of the next row, or to the drop zone |
| Focus fell to the page after Enter or Escape in a table cell | the field was replaced by a new button | the cell takes focus back |
| **Data: after editing a cell, "Salvar alterações" did nothing** (keyboard or mouse; also with the base branch's components) | Naive UI's cell tooltip threw during the next redraw; jsdom does not reproduce it | no tooltip component; full value on hover through `title` |

The cell focus outline was also clipped by the truncating wrapper; it is now drawn inside the cell. Screenshots of the Data screen: `dados-{desktop,mobile}-{empty,table,running,result,error}.png` and [`dados-desktop-cell-focus.png`](dados-desktop-cell-focus.png).

## Noticed, not changed

- Merge: when files are added while a removal notice is still showing, "Desfazer" can be read once more.
- Pages: selecting a page says "pressionado" but not the new "n de N páginas selecionadas" count.
- Data: the table is announced with its size and column numbers, not column names (header and body are separate tables, already listed in the report). Each cell button's name carries the column name.
