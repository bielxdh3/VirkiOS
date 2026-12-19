# Tool smoke fixtures

`create-fixtures.mjs` generates small synthetic text, image, audio, video, PDF, archive, and office-document fixtures for the all-tools browser smoke run. The files contain no user data or third-party media and are generated inside the throwaway test container.

The MP3, WAV, JPEG, GIF, and MP4 fixtures are encoded by `ffmpeg` inside the throwaway Playwright test container. Reports and generated files are written under `test-results/tools-smoke/`, which is ignored by Git.

## Run against a URL

From the repository root, start the local Compose stack, then run the Playwright smoke container on its network. CI uses this local Compose target only:

```sh
VIRKI_WASM_ORIGIN=http://virki-os:8080 docker compose -p virki-tools-smoke -f docker-compose.yml -f docker-compose.tools-smoke.yml up --build --detach --wait
docker run --rm --init --network virki-tools-smoke_default --shm-size=1g \
  --mount "type=bind,src=$(pwd)/app,dst=/work" --workdir /work \
  --env BASE_URL=http://virki-os:8080 \
  mcr.microsoft.com/playwright:v1.62.0-noble \
  bash -lc 'apt-get update && apt-get install -y --no-install-recommends ffmpeg && corepack enable && corepack prepare pnpm@12.6.0 --activate && pnpm install --frozen-lockfile && pnpm test:tools-smoke'
docker compose -p virki-tools-smoke -f docker-compose.yml -f docker-compose.tools-smoke.yml down --volumes --rmi all --remove-orphans
```

The read-only production run is started from this PC, never from a GitHub-hosted runner. From PowerShell, with Docker Desktop running and WSL memory below 16 GiB:

```powershell
$repoRoot = (Get-Location).Path
docker run --rm --init --shm-size=1g `
  --mount "type=bind,src=$repoRoot\app,dst=/work" --workdir /work `
  --env BASE_URL=https://util.biel.dev.br/ `
  --env TOOL_SMOKE_OUTPUT_DIR=test-results/tools-smoke-production `
  mcr.microsoft.com/playwright:v1.62.0-noble `
  bash -lc 'apt-get update && apt-get install -y --no-install-recommends ffmpeg && corepack enable && corepack prepare pnpm@12.6.0 --activate && pnpm install --frozen-lockfile && pnpm test:tools-smoke'
$smokeExit = $LASTEXITCODE
docker image rm mcr.microsoft.com/playwright:v1.62.0-noble
exit $smokeExit
```

The browser context blocks all non-GET/HEAD requests, uses a fresh context per tool, and runs at most four tool pages concurrently. The suite accepts an absolute `BASE_URL`; production is reserved for the local-PC command above.

If the target homepage returns HTTP 403, the suite derives routes from the checked-in tool and sub-app catalogs and tests those URLs directly. The report records which catalog source it used.

The Markdown report includes a row for each tested tool with its path, kind, status, error, and failure screenshot path, plus summary counts and separate failure and skipped-check lists.
