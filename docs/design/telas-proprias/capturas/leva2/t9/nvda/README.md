# NVDA check: video and GIF tools

NVDA (portable, silent, speech log level 12) with a visible Microsoft Edge on Windows 11, UI in Portuguese, against the Vite dev server. Same method and limits as [the base check](../../a11y/nvda/README.md): keys sent through Edge's debugging port (browse mode not exercised), files handed to the chooser directly, focus placed on the tool title by script before the first Tab.

## Which code each transcript is from

| Transcript | Template | Code |
|---|---|---|
| [video-add-audio](arquivos-video-add-audio.txt) | files | 87ad44c (after the screen reader merge). The engine was already stored, so the later loader fix is not on this path. |
| [images-to-gif](juntar-images-to-gif.txt) | merge | 87ad44c, same as above |
| [merge-video](juntar-merge-video.txt) | merge | Part 1: 87ad44c. Parts 2 and 3: the loader fix |

The merge-video transcript is put together from separate runs, labelled inside it. Runs in which the computer was being used for other things were discarded, because the speech log records every window. Desktop notification lines were removed.

## Results

| Tool | Labels | Option | Result ready | Error |
|---|---|---|---|---|
| video-add-audio | "Arquivo de áudio Escolher arquivo, botão", then the chosen file name | radio group, checkbox, spin button, combo box "2 de 4", text fields with hints | "Resultado pronto.", focus on "Baixar vídeo" | "O que aconteceu … O que fazer …" |
| images-to-gif | ordered list with positions, up/down/remove per picture | radio group, spin button with hint | "Resultado pronto.", focus on "Baixar GIF" | same explanation |
| merge-video | ordered list with positions | none | "Resultado pronto.", focus on "Baixar vídeo" | same explanation |

## Gaps found and fixed (tests in `app/src/virki/templates/a11y-nvda.test.ts`)

Both are in the one-time engine download, in the file and merge templates.

| Gap | Cause | Fix |
|---|---|---|
| Pressing the run button said nothing while 32 MB downloaded | the loader entered the page together with its live region | the message goes to the status region that is always on the page |
| Cancelling dropped focus to the page | the focused button left with the loader | focus goes to the run button; also when the download ends, fails or is retried |

The screenshots in the folder above were taken on 87ad44c. The fix changes nothing visible.

## Noticed, not changed

- video-add-audio: with a result on screen, the button for new files reads "Colocar áudio os novos" (shared text of the file template).
