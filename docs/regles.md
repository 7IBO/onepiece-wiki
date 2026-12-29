# Rules memo: what is OnePiece.wiki's own

Written on 2026-12-09, gaps read again on 2026-12-10, merges on 2026-12-26, legal texts on 2026-12-29. The rules shared by all of Thibault's
apps are not copied here: they come with the common kit, a plugin of his
Claude account (its floor at the start of each thread, `socle:rules` for a
topic, `socle:traps` for the tools; without the kit, 7IBO/socle `code/`).
This memo keeps only what is this repository's own, and wins where it says
more. `/CLAUDE.md` stays the contract: its hard rules are not repeated
here.

## What waits for Thibault here

- **A merge with a migration**. There is no production database: a
  migration here rewrites the JSON of `/data`, and the merge puts the
  result online. It is a pull request that does one of these, with a
  script or by hand (settled on 2026-12-26, Thibault can reopen it):
  - adds or changes a script in `/data/migrations/`, or its
    `applied.json`;
  - makes a schema change that `bun run check:compat` reports as
    breaking (examples in `docs/SCHEMA_SPEC.md`, « Breaking changes »);
  - renames entity ids, or runs an import with `overwrite`. This holds
    whatever label the pull request carries.
- **The R2 bucket** (images, `docs/IMAGES.md`): it is production storage.
  `bun run setup:r2-cors`, a bulk upload or a deletion there waits.
- **Turning on a scheduled workflow**: `data-sync.yml` is started by
  hand; a schedule would make it write to the repository on its own.
- **The board of a new page or a new design direction**, approved before
  it is coded (`docs/VISION.md`, `docs/DESIGN_PLAN.md`).

## Merges that do not wait

Vercel builds `main` at every push, so every merge is a production
release. Without a migration, a thread merges on its own (ADR-139) once
CI is green on the last commit and two independent reviews are answered
in the pull request. That covers the deploy, and a change to the legal
notice (`apps/web/src/lib/legal.ts`): it leaves after the same two reviews,
and Thibault is told right after, in the thread and on its ticket (his
rule of 2026-12-29, kit rule 3). Whatever else the merge carries from the
list above, or from the kit's (a publication, such as a licence, even
written in the legal notice, a spend, a bulk deletion), still waits.

- **Deploy config** (`vercel.json`, `apps/web/next.config.ts`, the Node
  version of `apps/web/package.json`'s `engines`, the dashboard's nitro
  preset and `NITRO_PRESET`) cannot be verified locally, and a pull request gets no
  preview deployment by itself. The thread starts one by hand for each
  project (Vercel's `create_deployment`, on the commit) and reads its
  pages; it checks both sites in production right after the merge, and
  reverts at once if one fails.
- **Pull requests labelled `via-dashboard` or `import`** keep their own
  path: an admin in the moderation queue (ADR-079,
  `GITHUB_INTEGRATION.md`). A thread does not merge them. The queue lists
  `via-dashboard` only, so an import opened by hand carries both labels;
  a thread never puts `via-dashboard` on anything else.

## Budgets and quotas

- **GitHub Actions**: the repository is public, its minutes are free. CI
  runs on ready pull requests only (`ci.yml`).
- **Vercel**: Thibault's Pro plan is shared by every app, with **100
  deployments per rolling 24 hours for the whole account**. Each push to
  `main` counts as one.
- **Linear**: the team's 250 unarchived tickets are shared by every app.

## Server and backups

- No VPS: the site and the dashboard run on Vercel. The server rules do
  not apply here.
- The source of truth is the JSON under `/data`, versioned in Git and
  kept by GitHub; SQLite is rebuilt at each build. Images live in R2 only.
- No uptime probe today: the site is behind Vercel Authentication, so a
  probe from outside would stay red (`docs/MONITORING.md`). The health
  routes answer and errors reach the console signed by Vercel.

## For the kit's LOCAL marks

- **Commands**: `bun install`, `bun run typecheck`, `bun run lint`,
  `bun test`, `bun run format`, `bun run validate`; build:
  `bun run -F @onepiece-wiki/dashboard build`. The `toolchain` skill
  gives the full sequence before a push.
- **Interface**: tokens in `apps/web/src/app/tokens.css` (`@theme`), the
  public site in `docs/WEB_APP.md`, taste and rejected directions in
  `docs/VISION.md`. UI in French and English (`web_locale` cookie); slugs
  and URLs in English.
- **Jobs**: the Fandom pipeline, `docs/FANDOM_SYNC.md` and the
  `fandom-*.yml` and `data-sync.yml` workflows, started by hand, all
  stopped since ADR-150 (no robot on Fandom).
- **Docs**: `docs/STATE.md` is read first by each thread; decisions are
  ADRs in `docs/DECISIONS.md`.

## Dated gaps to the shared rules (2026-12-10)

- The Fandom sync was designed for a CI schedule, against the jobs rule;
  nothing runs it since ADR-150.
- Older docs (`docs/STATE.md`, `docs/DEPLOYMENT.md`, part of
  `docs/DESIGN_PLAN.md`) and older commits are in French; new ones are in
  English.
