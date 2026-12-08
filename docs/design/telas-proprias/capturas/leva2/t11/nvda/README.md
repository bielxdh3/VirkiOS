# NVDA check: visual tools

NVDA (portable, silent, speech log level 12) with a visible Microsoft Edge on Windows 11, UI in Portuguese, against the Vite dev server, on the integration branch (#42). Same method and limits as [the base check](../../a11y/nvda/README.md): keys sent through Edge's debugging port (browse mode not exercised), files handed to the chooser directly, focus placed on the tool title by script before the first Tab.

All these tools use the visual template, so one was checked. Recorded on 88d6b88; the later number field fix does not touch this tool (it has no options).

| Transcript | Template | Labels | Progress | Result ready | Error |
|---|---|---|---|---|---|
| [video-crop](visual-video-crop.txt) | visual | player controls, crop area with its position, new position on each arrow | engine download announced, then "Recortando (10%)" to "(100%)" | "Resultado pronto.", focus on "Baixar vídeo" | damaged video: "O que aconteceu … O que fazer …" |

No gaps found. The engine cache was cleared and the network slowed by script so the download and the progress stay up.
