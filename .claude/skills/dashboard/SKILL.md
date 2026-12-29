---
name: dashboard
description: Use when working in apps/dashboard, TanStack Start routes, the schema-driven form generator, the /api/* server endpoints, Base UI components, or anything touching the dashboard's build or Vercel deploy. Covers server routes, the Vercel Build-Output gotcha, the frontend import rule, and the PR-based write flow.
version: "1.0.0"
---

# Dashboard (TanStack Start)

Admin editing app. Reads through `/api/*`; writes open GitHub PRs.
Full architecture: `/docs/DASHBOARD_ARCHITECTURE.md`, ADR-018/019.

## Stack & patterns

- **TanStack Start** (file-based routing + server routes), **Base UI**
  with **Tailwind v4**. No form or query library: `EntityForm` keeps
  its draft in React state, pages read the API through
  `src/hooks/use-api-resource.ts`, the schemas through the cached
  `use-schema-catalogue.ts` (ADR-145).
- **API**: every `/api/*` request goes through the splat server route
  `src/routes/api/$.ts` → `handleApiRequest` in `server/server.ts`. Add a
  new endpoint to that route table: do not scatter one file per
  endpoint.
- **Forms are 100% schema-driven**: no per-entity-type form code. If
  you're special-casing `character`, stop and drive it from the schema.
- **No business logic in components**: logic lives in `/packages`,
  imported. Components compose data + behaviour.
- **Writes → PRs** via `packages/github-client` (optimistic lock by
  file SHA, resume-PR, bulk cast edits). Never write `/data` directly
  at runtime.

## Frontend import rule

Under `apps/dashboard/src/**`, import WITHOUT `.ts`/`.tsx` extensions
(Vite resolves; `bun run check:frontend-extensions` enforces it). The
`server/` and `packages/` trees DO use explicit extensions.

## Deploy: do NOT regress (ADR / PR #23)

The Vercel project's Root Directory is `apps/dashboard`, with the
`tanstack-start` framework set in the project. The nitro **`vercel`**
preset (active when `VERCEL` is set) writes `.vercel/output` there, and
Vercel reads it in place: nothing is moved or declared by hand.

- The repo-root `vercel.json` is **not read** by this project. Do not
  « fix » it, and do not move `.vercel/output` in a build command: both
  were tried and broke the build or the preview (`docs/STATE.md`, « Dead
  ends »). `apps/dashboard/vercel.json` is read,
  and sets the install command alone: add no `framework`,
  `outputDirectory` or `buildCommand` there, they would win over the
  project's settings, which work.
- No directory named `api/` at the root of `apps/dashboard`: Vercel turns
  each of its files into a function and takes all of `/api/*` away from
  the app. The server code lives in `server/`.
- Under Node the server hands over its own request wrapper, which
  `new Request(req, …)` refuses. Tests run under Bun and do not see it:
  try a write on the built server (`node .output/server/index.mjs`, after
  a build without `VERCEL`).

Symptom to recognise: the app shell loads but `/api/schemas`,
`/api/auth/me`, … return 404 in production only. After a deploy that touches
this, `/api/schemas` must answer 200 (read it signed in to Vercel: the
project protects every deployment).
