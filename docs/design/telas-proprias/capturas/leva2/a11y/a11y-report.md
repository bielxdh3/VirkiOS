# Accessibility of the shared tool templates

Pull request: https://github.com/bielxdh3/VirkiOS/pull/41 (base `feat/leva-omnitools`).

## Fixed

| Problem | Fix |
|---|---|
| Option select exposed as a generic element; options had no roles; a "loading" image was read | `SelectField.vue`: combobox, listbox and option roles, name from the visible label, active option followed |
| Number field read as a textbox; +/- buttons unnamed | spin button with limits; buttons named after the field |
| Show-password eye unreachable by keyboard | keyboard button with a pressed state |
| Date and second-file fields without a usable name | named group / button named by field and action |
| No announcement when a run starts, ends or fails | `RunStatus.vue`: one persistent status region and one alert region in each of the seven templates, pt and en |
| Focus fell to the page when the run button was replaced | `keep-focus.ts` in the action row and file rows |
| Decorative icons read as unnamed graphics; viewer pages named without a role | icons hidden; pages exposed as images |
| A date option without a default crashed the form | only a number is passed to the date picker |

## Evidence

- **Tests:** `app/src/virki/templates/a11y.test.ts`, 20 tests: virtual screen reader on every template, axe with zero serious or critical violations (colour contrast off: jsdom has no layout). Written first: 18 of the first 19 failed before the fix.
- **CI:** typecheck, lint, all unit tests and build passed on `97c59ea`, which holds all the code. Later commits only add this report and the screenshots.
- **Transcripts:** `transcripts.md` in this folder.
- **Real browser** (headless Chromium, Vite dev server, `/split-text`, 1280 px and 375 px, English UI): the select is `combobox "How to split"` and opens and moves by keyboard; numbers are named spin buttons; after Enter on the run button focus stays there and the status reads "Result ready."; no page errors; no horizontal overflow.
- **No visual change:** `before/` (base `49c623c`) and `after/` in this folder. Four of six pairs are pixel-identical; the other two differ in 28 and 43 pixels by 1 level out of 255.

## Not covered

- JAWS and VoiceOver, and NVDA's browse mode commands. NVDA itself was run afterwards (see below).
- Data table pagination (more than 50 rows) is Naive UI `div`s: no role, name or keyboard access. Needs its own fix.
- Data table header and body are separate tables, so the browser does not tie a cell to its column header.
- Naive UI's English placeholders ("Please Input", "Select Date and Time") show and are read in every language.
- The password and date option kinds are only exercised by tests; no tool uses them yet.

## NVDA check

NVDA 2026.3.2 with Edge on Windows, one tool per template, keyboard only. Method, per-tool results and transcripts: [`nvda/README.md`](nvda/README.md).

- All seven templates announce their controls, the option's role and value, "result ready" and the plain-language error.
- It found gaps the virtual screen reader had not: repeated or removed files not announced, focus lost after removing or after editing a cell, and, in the Data template, saving broken after any cell edit. All are fixed test first in this pull request.

