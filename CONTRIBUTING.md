# Contributing

## Setup

- Node 24 LTS (`.nvmrc`; `engines` requires 22.12 or newer). `nvm use` picks it up.
- `npm ci`
- Copy `.env.example` to `.env.local` if you want a real MongoDB. Leave `MONGODB_URI` empty to use an in-memory MongoDB for dev and tests.

## Scripts

| Script                            | What it does                                                                                  |
| --------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run dev`                     | Dev server on port 3000                                                                       |
| `npm run build` / `npm start`     | Production build; serve it on port 3210                                                       |
| `npm run typecheck`               | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`)                                           |
| `npm run lint`                    | ESLint with zero warnings allowed                                                             |
| `npm run format` / `format:check` | Prettier                                                                                      |
| `npm test` / `test:watch`         | Vitest: unit, integration (in-memory MongoDB) and component tests                             |
| `npm run test:coverage`           | Vitest with v8 coverage and thresholds                                                        |
| `npm run test:e2e`                | Playwright end-to-end and axe checks against the production build (run `npm run build` first) |
| `npm run audit`                   | `npm audit` on production dependencies, failing on high or critical                           |
| `npm run check`                   | typecheck, lint, format check and tests: run this before opening a pull request               |

## Where code goes

- `lib/` (outside `lib/server`): pure logic with no I/O. The rollup, uptime and the console's workflow (`lib/console/workflow.ts`) live here and are unit tested.
- `lib/server/`: data access, sessions, HTTP helpers and request schemas. Every file starts with `import "server-only"`. All request validation lives in `lib/server/schemas.ts`.
- `app/`: routes only. `app/(public)` is the prerendered public site; `app/console` and `app/api/console` are the console.
- `components/`: UI. Public components must work when rendered from either the seed data or a console sandbox; take data as props.

## Standards

- TypeScript strict mode. No `any`; if one is unavoidable, explain it in a comment.
- Business rules go in the workflow reducer, not in route handlers or components. The server enforces them; the client only reuses them for previews.
- The audit log is append-only. Do not add update or delete paths for it; a test will fail if you do.
- Never pass a raw request object into a Mongo filter; validate with zod and scope by `sandboxId`.
- Accessibility: every control has a label, errors are tied to fields with `aria-describedby`, dialogs manage focus, and all flows work with the keyboard. The axe checks must stay at zero serious or critical issues.
- No stat-card rows, all-caps labels or pill chips; follow the existing tokens in `app/globals.css`.
- Short doc comments on exported functions in `lib/console` and `lib/server`.

## Commits and pull requests

- Conventional Commits (`feat(console): ...`, `fix(server): ...`, `test: ...`, `docs: ...`).
- Keep commits small and passing. CI runs typecheck, lint, format check, unit and integration tests with coverage, Playwright with axe, `npm audit`, and a Semgrep static scan (CodeQL code scanning needs GitHub Advanced Security, which this private repository does not have).
