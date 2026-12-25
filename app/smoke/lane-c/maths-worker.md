# Lane C Maths Worker Brief

## Goal

Author real browser coverage for the nine no-file main-app Maths tools listed below. A tool only counts as tested after hosted CI runs the built app in Chromium, supplies known input through the UI, and asserts the actual visible user output for every option and output format. Source inspection and mock-based tests do not count as coverage.

Routes:

- `/arithmetic-sequence`
- `/binary-calculator`
- `/fraction-decimal-converter`
- `/math-evaluator`
- `/math-formats-converter`
- `/number-to-words`
- `/sum-numbers`
- `/tip-calculator`
- `/trigo-viewer`

## Required preflight

Before planning or editing, perform the project-scoped AI Memory retrieval required by `E:\CodexGlobal\AGENTS.md` and `E:\CodexGlobal\skills\ai-memory-retrieval\SKILL.md`. Read and follow the full Ponytail skill at `E:\CodexGlobal\skills\ponytail\SKILL.md`, the applicable Superpowers testing skill at `E:\CodexGlobal\skills\superpowers-source\skills\test-driven-development\SKILL.md`, and the Playwright skill at `C:\Codex\.codex\skills\playwright\SKILL.md`. Read the applicable repository `AGENTS.md` files and relevant tool UI/source files before writing cases. Do not run tests or a browser locally; only hosted CI may establish acceptance.

## Deliverables

Own only these files:

- `app/smoke/lane-c/maths-catalog.md`
- `app/src/tools/lane-c/maths.e2e.spec.ts`

Do not change the main catalog, CI workflow, production code, or files assigned to another worker. Do not commit or push. Use English for repository text.

The catalog must list, for every route, each UI input and action, every option/output format exercised, and the exact visible output expected. The Playwright spec must drive the actual built app through UI controls and compare displayed text/numbers or generated content. Use deterministic inputs. Exercise every option and format. For interactive or visual results, assert the content shown to the user, not only that an element or route exists. Do not count HTTP status, response headers, mocked converters, or service-only checks as tested tools. If a route genuinely cannot be verified, record the concrete CI limitation in the catalog and leave an always-failing test for it; never skip or mark it tested.

## Handoff

Do a static review of only the authored files for exact output/source alignment, absence of skipped/only tests, and whitespace issues. Do not run local tests or browser automation. Then send `worker_done` with the deliverables and any concrete blockers. Do not claim tested coverage before hosted CI passes.
