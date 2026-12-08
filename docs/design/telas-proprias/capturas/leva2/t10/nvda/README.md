# NVDA check: image tools and PDF to EPUB

NVDA (portable, silent, speech log level 12) with a visible Microsoft Edge on Windows 11, UI in Portuguese, against the Vite dev server, on the integration branch (#42). Same method and limits as [the base check](../../a11y/nvda/README.md): keys sent through Edge's debugging port (browse mode not exercised), files handed to the chooser directly, focus placed on the tool title by script before the first Tab.

All these tools use the file template, so one was checked. Recorded on 88d6b88 plus the fix below.

| Transcript | Template | Labels and options | Result ready | Error |
|---|---|---|---|---|
| [image-rotate](arquivos-image-rotate.txt) | files | radio group, combo box with its hint, spin button with its hint | "Resultado pronto.", focus on "Baixar arquivo" | empty angle: "Corrija a opção e rode de novo." and why; damaged picture: "1 arquivo não pôde ser lido" and why |

## Gaps found and fixed (tests in `app/src/virki/templates/a11y-nvda.test.ts`)

| Gap | Cause | Fix |
|---|---|---|
| After correcting the angle, Tab went past the run button | a number field with its own comma parser hands the value over only on blur, so the button was still disabled when Tab was pressed | the value is taken while typing; half-typed text and numbers outside the limits wait for blur |
| An empty angle was called "1 arquivo não pôde ser lido" and "não deu para ler" | the error had no label of its own (same for two number mistakes in image-to-pdf-pages) | labels "confira o ângulo" and "confira os números" |

The first gap concerned every number option in the app. The two `image-rotate-error-angle` screenshots were retaken with the fix.

## Noticed, not changed

- Running again can speak a cut-off piece of the previous message first (" tente d").
