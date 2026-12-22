# Tool smoke fixtures

`known-failures.json` lists routes that fail on the Compose stack, with the reason. They stay in the report as `failed (known)` but do not fail CI. Any other failure does. Remove a route from the list once it passes.

`create-fixtures.mjs` generates small synthetic text, image, audio, video, PDF, archive, and office-document fixtures for the all-tools browser smoke run. The files contain no user data or third-party media and are generated inside the throwaway test container.

The MP3, WAV, JPEG, GIF, and MP4 fixtures are encoded by `ffmpeg` inside the throwaway Playwright test container. Reports and generated files are written under `test-results/tools-smoke/`, which is ignored by Git.

## Run against a URL

From the repository root, start the local Compose stack, then run the Playwright smoke container on its network. This is the default pull request CI target:

```sh
VIRKI_WASM_ORIGIN=http://virki-os:8080 docker compose -p virki-tools-smoke -f docker-compose.yml -f docker-compose.tools-smoke.yml up --build --detach --wait
docker run --rm --init --network virki-tools-smoke_default --shm-size=1g \
  --mount "type=bind,src=$(pwd)/app,dst=/work" --workdir /work \
  --env BASE_URL=http://virki-os:8080 \
  --env SMOKE_TARGET=compose \
  mcr.microsoft.com/playwright:v1.62.0-noble \
  bash -lc 'apt-get update && apt-get install -y --no-install-recommends ffmpeg && corepack enable && corepack prepare pnpm@12.6.0 --activate && pnpm install --frozen-lockfile && pnpm test:tools-smoke'
docker compose -p virki-tools-smoke -f docker-compose.yml -f docker-compose.tools-smoke.yml down --volumes --rmi all --remove-orphans
```

Manual production dispatch uses the read-only hosted target below.

The read-only production run uses the same GitHub-hosted CI workflow and synthetic fixtures. Dispatch the `CI` workflow on the task branch with `smoke_target=production`:

```sh
gh workflow run ci.yml --ref test/smoke-all-tools -f smoke_target=production
```

The production mode skips Compose and runs the Playwright container on the hosted runner's outbound network. The browser context blocks all non-GET/HEAD requests, uses one isolated context per worker, clears cookies and web storage between tools, and runs at most four tool pages concurrently. It does not require credentials or perform production writes. The default `compose` target remains the pull request CI path.

Pull request Compose smoke runs eight catalog shard jobs on separate GitHub-hosted runners. Each job starts its own Compose stack and runs four tool pages, with a 40-second deadline per tool so the full navigation, functional output, and observation waits fit inside the cap. CI merges the shard reports into `test-results/tools-smoke/tool-smoke.json` and `tool-smoke.md`. The manual production target uses one shard with at most four concurrent tool pages to keep read-only production traffic bounded.

If the target homepage returns HTTP 403, the suite derives routes from the checked-in tool and sub-app catalogs and tests those URLs directly. The report records which catalog source it used.

The Markdown report includes a row for each tested tool with its path, kind, status, error, and failure screenshot path, plus summary counts and separate failure and skipped-check lists.
