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
- **Called twice**: the route starts nothing while a run waits or is under
  way, nor within two hours of one that succeeded. Two calls at the same
  instant may both start one: the workflow runs them one after the other,
  and the second writes the same data.
- **Bounds**: one call a second to Fandom, 60 minutes, 5 % of the pages.
- **By hand**: GitHub, Actions, `data-sync`, « Run workflow ». A missed day
  needs nothing: the next run reads every page that is behind.
- **Its runs**: GitHub, Actions, `data-sync`.
- **Turning it off**: disable the schedule in Vercel, or the workflow in
  GitHub's Actions. Removing `CRON_SECRET` acts only at the next
  deployment.

### Turning it on, in this order

The workflow has never run on GitHub, and `vercel.json` can only be checked
on the platform.

1. Let GitHub Actions open pull requests (`FANDOM_SYNC.md`).
2. Run `data-sync` by hand once and read its pull request.
3. Give the App `actions: write` and accept it on the installation.
4. Create `CRON_SECRET` in the dashboard's production variables.
5. Merge the schedule: a variable reaches only the deployments made after
   it.
6. Check that Vercel lists the schedule, and that its first call answers
   202 (a 401 or a redirect means the call does not reach the route).
7. Add the probe below.

The way back: revert the merge, which removes the schedule.

## Knowing it stopped

- The route fails (the App lost its right, GitHub is down), or the last
  run on GitHub failed when the next day's call comes: the error goes to
  the console like the dashboard's others (`MONITORING.md`).
- No run succeeded for 28 hours: `GET /api/health/jobs` on the dashboard
  answers 503, as it does when GitHub cannot be read. It reads GitHub
  every five minutes at most.
- **The probe** must look for `"sync":"on time"`, not for a 200: without
  its secret the job is `off` and the route answers 200. None reads it
  yet; it is the only thing that sees a schedule that no longer calls.
