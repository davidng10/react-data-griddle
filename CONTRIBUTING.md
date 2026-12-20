# Contributing

## Set up once

Use Node 24 and the pnpm version in the root `packageManager` field. Then install
the dependencies and the Playwright browser:

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
```

## Make a change

Every change goes through the same six steps.

### 1. Create a branch

Create a feature or fix branch from `main`. There is no long-lived `dev` branch.
Plan what goes into a release with issues and milestones.

### 2. Run the dev app

| Run                     | To                                                              |
| ----------------------- | --------------------------------------------------------------- |
| `pnpm dev:sandbox`      | iterate on the source, with the grid alone on the page          |
| `pnpm dev:sandbox:dist` | check the built package in the same sandbox (macOS, Linux only) |
| `pnpm dev`              | work on docs pages, or see the grid inside them                 |

`pnpm dev` builds the library once, then runs two processes side by side:

- `data-griddle`: watches `packages/data-griddle/src/` and rebuilds `dist/` on each
  save.
- `@data-griddle/docs`: serves the docs site, usually at
  <http://localhost:3000/docs/>. Use the URL that `next dev` prints.

#### See your change

| To check                                           | Open                                              | Source                                  |
| -------------------------------------------------- | ------------------------------------------------- | --------------------------------------- |
| The grid alone, on the source, with layout presets | `http://localhost:5173/`, from `pnpm dev:sandbox` | `apps/sandbox/`                         |
| Core props on one large grid                       | `/docs/examples/playground/`                      | `apps/docs/components/playground/`      |
| A feature, such as editing                         | `/docs/features/<feature>/`                       | demos in `apps/docs/examples/features/` |
| Guides, such as styling                            | `/docs/guide/<guide>/`                            | demos in `apps/docs/examples/guide/`    |

The Playground toggles row selection, reordering, resizing, frozen columns, editable
cells, loading and empty states, row count, and row height. Custom renderers and
editors, validation, custom checkboxes, imperative focus, and theming have demos
only on their feature and guide pages.

Files in `apps/docs/examples/` may import only `react`, `data-griddle` (including
`data-griddle/styles.css`), and relative paths inside `apps/docs/examples/`. This keeps
each example ready to copy and paste. ESLint rejects any other import, such as
`next/*` or `@/components/*`, on commit and in CI.

#### Use the sandbox

The sandbox renders the grid with only its own CSS, without the docs layout or styles.
It has the same toggles as the docs Playground, and a layout picker that keeps its
choice in the URL. `?layout=` is `full`, `flex`, `fixed`, `resizable`, or `unsized`. The
`unsized` preset shows what happens when the grid's parent has no height: the grid grows
to fit every row, so nothing is virtualized. Keep the row count low there.

The **Dark** checkbox applies the docs site's dark grid theme, from `apps/docs/app/grid-dark.css`. It
also stays in the URL, as `?theme=dark`. In light mode the grid uses only its own defaults.

Most edits to `packages/data-griddle/src/` apply in place and keep scroll and selection.
An edit in `core/store/` reloads the page, because a mounted grid keeps the stores it
started with. To reset the grid by hand, select **Remount**. In
`pnpm dev:sandbox:dist`, every JavaScript edit reloads the page.

`pnpm dev:sandbox` runs on the source, where the components import their own CSS. A
missing `data-griddle/styles.css` import therefore shows up only in
`pnpm dev:sandbox:dist` or `pnpm check:consumers`.

#### How edits reach the page

The docs app imports the built `dist/`, the same files that consumers install, not
the source. When you save a file in `src/`, the watcher rebuilds `dist/` and Fast
Refresh applies most edits in place, keeping scroll and selection. After an edit in
`core/store/`, reload the page yourself: a mounted grid keeps running the old store
code. If another change doesn't appear, check the `data-griddle` output in the terminal
for a build error.

A type error in `src/` stops `pnpm dev` from starting, because the first build emits
type declarations. Fix the error and run `pnpm dev` again. Once the watcher is
running, it prints type errors and keeps watching, and the next clean save
recovers.

Unit tests and the browser-test harness run against the source instead. See
[Write a browser test](#write-a-browser-test).

To find the code behind a behaviour, start with the
[Where to look](INTERNALS.md#where-to-look) table in [INTERNALS.md](INTERNALS.md). The same file
covers the code conventions, the rendering model, and the performance constraints.

### 3. Add or update tests

Tests run against the source, so you don't need a build. Unit tests live in
`packages/data-griddle/src/`. Browser tests live in `e2e/`.

| Kind    | File pattern                            | Command         | Use it for                                  |
| ------- | --------------------------------------- | --------------- | ------------------------------------------- |
| Core    | `*.test.ts`, runs in Node               | `pnpm test`     | stores, geometry, and other plain-TS logic  |
| DOM     | `*.test.tsx`, runs in jsdom             | `pnpm test`     | component behaviour, keyboard, focus, ARIA  |
| SSR     | `*.ssr.test.tsx`, runs in Node          | `pnpm test`     | server rendering                            |
| Browser | `e2e/specs/*.spec.ts`, runs in Chromium | `pnpm test:e2e` | layout, pointer and touch events, scrolling |

Write a browser test only when jsdom can't model the behaviour. To add one, see
[Write a browser test](#write-a-browser-test).

### 4. Run the checks for your change

| If you changed                                           | Run                    |
| -------------------------------------------------------- | ---------------------- |
| anything in `src/`                                       | `pnpm test`            |
| pointer, touch, editing, reorder, or layout behaviour    | `pnpm test:e2e`        |
| public types or exports                                  | `pnpm verify:static`   |
| `package.json`, `build.mjs`, the shipped CSS, or exports | `pnpm check:consumers` |

If you aren't sure, run `pnpm verify`. It runs all four CI jobs in sequence. It is
slow, and it is the only local command that matches CI.

`pnpm test` and `pnpm test:e2e` never build the package. A broken `dist/`, `exports`
map, or `.d.ts` passes both. Only `pnpm check:consumers` packs the library and
installs it into real Vite and Next.js apps.

### 5. Commit and push

Husky runs two hooks. On commit, lint-staged runs ESLint and Prettier on the staged
files. On push, `pnpm build:lib` builds the library and `pnpm lint:tsc` typechecks
the whole workspace. The build runs first because the docs app typechecks against
`dist/`.

The hooks don't run tests, and `--no-verify` skips them. A push that passes the
hooks can still fail CI.

### 6. Open a pull request

Open the pull request against `main`. Give it a
[Conventional Commit title](#write-the-pull-request-title-for-the-changelog).

CI checks the title and runs four jobs in parallel. Each job has a local command:

| CI job           | Local command           | What it runs                                              | Tests the |
| ---------------- | ----------------------- | --------------------------------------------------------- | --------- |
| Static checks    | `pnpm verify:static`    | library, docs, and sandbox build, ESLint, types, Prettier | both      |
| Unit tests       | `pnpm verify:unit`      | Vitest in Node, jsdom, and SSR projects                   | source    |
| Browser checks   | `pnpm verify:e2e`       | Playwright scenarios for touch, editing, reorder          | source    |
| Packed consumers | `pnpm verify:consumers` | packed tarballs in isolated Vite and Next.js apps         | package   |

For what the packed-consumers job checks, read
[PACKAGE_VERIFICATION.md](docs/PACKAGE_VERIFICATION.md). Only CI decides whether a
pull request can merge.

## Write the pull request title for the changelog

GitHub squash merges use the pull request title as the commit subject. Release
Please reads that subject to pick the version and write the release notes. Keep
each pull request to one change. Write the title for users, because it becomes the
changelog entry.

```text
fix(keyboard): restore focus after editing
feat(columns): add visibility controls
feat(editing)!: change the commit callback arguments
docs: explain controlled selection
```

The accepted types are `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`ci`, `chore`, `style`, and `revert`. The scope in parentheses is optional. It
labels the area and doesn't pick a package or create a separate release. To mark a
breaking change, add `!` and describe the migration in the pull request body.

Before 1.0, a fix bumps the patch version, and a feature or breaking change bumps
the minor version. From 1.0, a breaking change bumps the major version. Docs, test,
CI, and maintenance changes don't trigger a release on their own. Each release gets
one bump, and its most significant change picks the size.

## Write a browser test

Browser tests never use the docs app. Each `e2e/scenarios/<name>.tsx` default-exports
a component that mounts the library source. `e2e/main.tsx` serves that component at
`/?s=<name>`, so a new scenario needs no registration.

1. Add `e2e/scenarios/<name>.tsx`.
2. Add a spec in `e2e/specs/` that opens the scenario with `page.goto("/?s=<name>")`.
   To pass data to one test, use `page.addInitScript`.
3. Run `pnpm test:e2e`. It builds the scenarios in production mode and serves them.
   Playwright flags pass through, for example `pnpm test:e2e --ui` or a spec path.

To view a scenario by hand, run `pnpm exec vite -c e2e/vite.config.ts` and open
`/?s=<name>`.

When a test fails, Playwright saves a trace in `test-results/`. To open it, run
`pnpm exec playwright show-trace <path>`. To open the HTML report, run
`pnpm exec playwright show-report`. CI uploads both when the browser job fails.

## Test on a phone

To reach `pnpm dev` from a phone through ngrok, put the tunnel hostname in
`apps/docs/.env.local`. Leave out `https://` and the port. Then restart `pnpm dev`.

```dotenv
DEV_TUNNEL_HOST=your-tunnel.ngrok-free.dev
```

The dev app adds this hostname to the Next.js `allowedDevOrigins` setting, so the
dev WebSocket can connect through the tunnel. Without the hostname, the page can stay
on its server-rendered skeleton. Update the value when your tunnel hostname changes.
Git ignores `.env.local`.

## Edit only the root README

`prepack` generates the package README from the root `README.md`, and Git ignores the
generated copy. User guides live in the docs site, under `apps/docs/content/docs/`.
Maintainer docs live in `docs/`.

## Leave versions to Release Please

Don't bump package versions in a feature pull request. Release Please keeps a
release pull request open with the pending version and changelog. A maintainer merges
it when the release is ready. For publishing, recovery, the 1.0 transition, and
account setup, read [Releasing Data Griddle](docs/RELEASING.md).
