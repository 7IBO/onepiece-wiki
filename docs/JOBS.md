# Scheduled jobs

What the wiki does on its own. Times are in UTC. A job added in the code
is added here in the same pull request.

## `data-sync`, every day at 05:23

- **What**: reads what Fandom changed on the pages we follow and proposes
  it in one draft pull request (`FANDOM_SYNC.md`). It deletes nothing and
  merges nothing.
- **How**: the Vercel Schedule of `apps/dashboard/vercel.json` calls
  `GET /api/cron/sync` with `CRON_SECRET`; the route
  (`apps/dashboard/server/cron-sync.ts`) starts the workflow
  `data-sync.yml` on `main` as the GitHub App.
- **Needs**: `CRON_SECRET` in the dashboard's production variables, the
  App's permission `actions: write`, and for GitHub Actions the right to
  open a pull request (`FANDOM_SYNC.md`). Without the secret the route
  answers 401 and the job is off.
- **Never twice**: the route starts nothing while a run waits or is under
  way, nor within two hours of one that succeeded; the workflow has a
  concurrency group, and a second run writes the same data.
- **Bounds**: one call a second to Fandom, 60 minutes, 5 % of the pages.
- **By hand**: GitHub, Actions, `data-sync`, « Run workflow ». A missed day
  needs nothing: the next run reads every page that is behind.
- **Its runs**: GitHub, Actions, `data-sync`.
- **Turning it off**: `vercel schedules disable data-sync`, or remove the
  secret.

## Knowing it stopped

- The route fails (the App lost its right, GitHub is down): the error goes
  to the console like the dashboard's others (`MONITORING.md`).
- No run succeeded for 26 hours: `GET /api/health/jobs` on the dashboard
  answers 503 with `"ok":false`. It covers a failed workflow as well as a
  schedule that no longer calls. It reads GitHub every five minutes at
  most. A probe has to read it; none does yet.
