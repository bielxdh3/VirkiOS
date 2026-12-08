# NVDA check: audio tools

NVDA (portable, silent, speech log level 12) with a visible Microsoft Edge on Windows 11, UI in Portuguese, against the Vite dev server, on the integration branch (#42). Same method and limits as [the base check](../../a11y/nvda/README.md): keys sent through Edge's debugging port (browse mode not exercised), files handed to the chooser directly, focus placed on the tool title by script before the first Tab.

Recorded on 88d6b88 plus the number field fix described in [the T10 check](../../t10/nvda/README.md).

| Transcript | Template | Labels and options | Result ready | Error |
|---|---|---|---|---|
| [audio-speed](arquivos-audio-speed.txt) | files | spin button with its hint, radio group "1 de 3" | "Resultado pronto.", focus on "Baixar áudio" | empty speed: "Corrija a opção e rode de novo." and why; damaged file: "1 arquivo não pôde ser lido" and why |
| [merge-audio](juntar-merge-audio.txt) | merge | ordered list with positions, up/down/remove per file, radio group | same; the player's controls are reachable | damaged file: "O que aconteceu … O que fazer …" |

## Noticed, not changed

- With a result on screen, the button for new files reads "Mudar velocidade os novos" (shared text of the file template, also noted in the video check).
- Running again can speak a cut-off piece of the previous message first ("a velocidade 1 d", "le toca.").
- Edge sometimes names the result player "Não é possível reproduzir a mídia." although it plays: the element has no error, is fully loaded and reports its length.
