# Contributing

## Before you start

- For a bug, open an issue with a reproduction first, unless the fix is a one-line change.
- For a new feature or a behaviour change, open an issue to agree on the shape before writing code.
  This package keeps a small public surface on purpose.
- Report security problems privately, as described in [SECURITY.md](SECURITY.md). Do not open a
  public issue.

## Local setup

You need Node.js 24 (24.11.1 or later) and pnpm. The repository pins Node 24 in `.nvmrc`.

```sh
nvm use
pnpm install
pnpm quick:test
```

## Checks

Run the repository scripts, not the bare tools. They carry the flags used by CI.

| Script                    | What it does                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm format:check`       | Checks formatting on repository files                                                 |
| `pnpm lint`               | Runs ESLint with the AdonisJS config (`--max-warnings 0`)                             |
| `pnpm typecheck`          | Runs TypeScript without emitting                                                      |
| `pnpm quick:test`         | Runs the Japa test suite                                                              |
| `pnpm test`               | Runs `pnpm lint` and `pnpm quick:test` with 100% coverage                             |
| `pnpm check`              | Runs formatting, lint, typecheck and the covered SQLite suite                         |
| `pnpm check:changed`      | Checks the files changed since `origin/main`; `--static` leaves out suites and builds |
| `pnpm test:pg`            | Runs the suite against PostgreSQL (`DB_CLIENT=pg`)                                    |
| `pnpm build`              | Compiles to `build/` and emits declarations                                           |
| `pnpm test:built-exports` | Builds and checks ESM exports, declarations and package contents                      |
| `pnpm test:consumer`      | Packs the package and verifies a clean TypeScript + runtime consumer install          |
| `pnpm release`            | Runs the release readiness gate (`bin/release_check.sh`)                              |

## Documentation

Run `pnpm install --frozen-lockfile` before using the documentation scripts.

| Script              | What it does                                                                            |
| ------------------- | --------------------------------------------------------------------------------------- |
| `pnpm docs:check`   | Validates repository Markdown links, anchors, and source examples from a fresh checkout |
| `pnpm docs:api`     | Generates the API reference from the TypeScript entry points                            |
| `pnpm docs:dev`     | Generates the API reference and serves the documentation site locally                   |
| `pnpm docs:build`   | Generates the API reference and builds the site into `docs/dist`                        |
| `pnpm docs:preview` | Serves the built site locally with search enabled.                                      |
