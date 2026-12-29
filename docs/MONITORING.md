# Monitoring

What tells us the wiki is down, slow or failing, before a reader does.
Two channels, as for every app of Thibault's (7IBO/socle,
`ops/shared-tools.md`): **Better Stack** for what falls or goes silent,
**the console** (console.7ibo.dev) for the errors. ADR-137.

## 1. Probes (Better Stack)

Two probes for the public site (home page and health), as for every
public site of Thibault's, and one for the dashboard, which is a second
site on its own domain. The home page probe can be created before this
monitoring reaches production; the two health probes come after the
merge, once their routes answer, or they would start red. None of the
three exists today (the home page probe was deleted): the site is behind Vercel Authentication since
2026-12-13, so a probe from outside would stay red until the site opens again.

Settings of every probe: every 180 s, four regions (eu, us, as, au),
confirmation 60 s, recovery 180 s, **timeout 30 s**, alert by e-mail.

| Probe                                | URL                                          | Passes when                      |
| ------------------------------------ | -------------------------------------------- | -------------------------------- |
| OnePiece.wiki · page d'accueil       | `https://onepiece.wiki/`                     | the page holds `Latest releases` |
| OnePiece.wiki · santé (site et base) | `https://onepiece.wiki/api/health`           | the body holds `"ok":true`       |
| OnePiece.wiki · dashboard            | `https://dashboard.onepiece.wiki/api/health` | the body holds `"ok":true`       |

The home page's keyword is `Latest releases`, not the title: the title is
in the document shell and survives an error page, while the releases are
read from the corpus. The home page is served in English to a client with
no cookie and no `Accept-Language`, which is what a probe is. Once the
home page is served from the CDN cache, that probe reads the cached copy
and only the health probe still reaches the function.

### Why the timeout matters

Since 2 December 2026 the site's single function (`/__server`) has hung
until Vercel's 300 s limit on 430 requests, on every kind of path
(`/`, lists, entity pages, even `/robots.txt`): the whole process stops
answering, not one page. No error is thrown, so nothing reaches the
console; the probes see it as a timeout after 30 s, from four regions.

## 2. Health routes

- **Site**, `GET /api/health` (`apps/web/src/routes/api.health.ts`,
  `apps/web/server/health.ts`): reads the highest chapter and episode
  from the SQLite artifact. `200 {"ok":true,"chapters":…,"episodes":…,"ms":…}`
  when the corpus answers with chapters, `503 {"ok":false,…}` otherwise.
  `cache-control: no-store`, so each probe reaches a function.
- **Dashboard**, `GET /api/health` (`apps/dashboard/server/monitoring.ts`):
  `ok` while the GitHub App config loaded, since without it no
  contribution can be saved. It does not call GitHub.
- **The daily sync**, `GET /api/health/jobs` on the dashboard: `JOBS.md`.

## 3. Errors to the console

`@onepiece-wiki/console-errors` posts each error to
`POST https://console.7ibo.dev/api/ingest/errors`, in the console's common
format (7IBO/console `src/lib/ingest.ts`, the same body as Koleko's
`lib/server/console-errors.ts`): `source`, `name`, `message`, `stack`
(frames only), `route`, `method`, `version` (`VERCEL_GIT_COMMIT_SHA`),
`environment` (`VERCEL_ENV`), `at`, `routeType`.

No personal data leaves, which is why the privacy notice needs no new
processor: the console is Thibault's own tool, and what leaves names no
one: never a full address, a cookie or an IP; the
message, the route and the stack are scrubbed of e-mails, query strings,
long tokens, runs of 6 digits or more and quoted values. A browser frame
keeps its script path (`/assets/…`). 2.5 seconds, no retry, a given error
(source, route, name, message with its numbers out) once a minute per
copy of the server; an error object is sent once even if two layers see
it.

Where errors are caught:

| Where                                            | What                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------- |
| `apps/web/src/instrumentation.ts`                | Next's `onRequestError`: a page, a route handler or a server action that throws |
| `apps/web/src/app/error.tsx`, `global-error.tsx` | a render error caught by a boundary, in the browser                             |
| `apps/web/src/lib/client-errors.ts`              | uncaught errors and rejections of the site's own scripts                        |
| `apps/dashboard/server/server.ts`                | an `/api/*` request that ends in the final 500                                  |

A thrown `redirect()` or `notFound()` is routing, not a failure, and is
not sent. The browser holds no token: it posts to `POST /api/client-error`
on the site, which checks the body (`clientErrorSchema`: four fields,
size-capped, nothing else), scrubs it and sends it on with
`source: "client"`. The relay always answers 204. It takes only JSON,
only from the site's own pages (`sec-fetch-site: same-origin`, or an
`Origin` equal to the site's, in `src/app/api/client-error/route.ts`),
and passes ten reports a minute per server copy,
far under the console's 60 a minute per app, so the server's errors
always find room. A page sends at most five reports; errors from browser
extensions are ignored.

A page that fails on the server is sent once by `onRequestError`; the
browser's boundary only sees Next's digest of it and sends that too
(`render`). Kept on purpose: the second says which page the reader saw
break.

### The token: Vercel's signature

In production, each send carries a token Vercel signs for the console
(`getVercelOidcToken({ audience: 'https://console.7ibo.dev' })`, from
`@vercel/oidc`), as the common rule asks of every app on Vercel
(7IBO/socle `code/console.md`). The console checks the issuer, the
audience, the team and that the subject is the production of one of the
two projects it lists for the wiki (`one-piece-wiki-v4-web`,
`one-piece-wiki-v4-dashboard`, 7IBO/console `src/lib/apps.ts`). Nobody
makes or pastes a token. A preview's signature would be refused, so
previews and local runs do not sign: they send nothing unless
`CONSOLE_INGEST_TOKEN` is set there.

Both apps run on Node (the site since its Next.js rebuild, ADR-141). On
Bun, the request context `@vercel/oidc` reads held no
`x-vercel-oidc-token` header, so each request of the site still hands
its own header to the package (`rememberOidcToken`), which exchanges it
for the console's audience. On Node the package finds the header itself,
as on the dashboard: the call is now a fallback, kept until a signed
send from the site is seen at the console, then removed.

`CONSOLE_INGEST_TOKEN`, if ever set in a project, is used only when the
signature fails (2 s at most to get it: a cold function needed more than
one). Once signed errors are seen
arriving, the console's own `INGEST_TOKEN_ONEPIECE` can go.

Every send is handed to Vercel's `waitUntil` (`inBackground`): it leaves
after the answer, never delays a page, and is not lost when the function
freezes. `waitUntil` reads the same request context, which Vercel's Node
functions give (the dashboard's sends leave that way); on the site it is
proven by the same first signed send as above.

### Sign of life and test error

Each server process pings `POST https://console.7ibo.dev/api/ingest/ping`
at its first request, then at the first request of each day
(`keepAlive`), signed the same way; a ping that fails is tried again an
hour later. Once the wiki has pinged, 26 hours
with nothing from it is a line of the console's « À traiter ».

The proof that the tie works is one test error seen in the console's
Erreurs: an admin of the dashboard sends it with
`POST https://dashboard.onepiece.wiki/api/admin/console-test` while
signed in (it answers `{"sent":true}` when the console took it; a second
try within the minute is held back).

To stop the sending: take the wiki's projects out of `vercel` in the
console's `src/lib/apps.ts`, or remove the package's calls.

## 4. Known gaps

- A hang throws nothing: it is seen by the probes only (section 1).
- The site's legal notice, still to come, says what the wiki keeps; a
  sentence that error reports, which name no one, go to Thibault's
  console belongs there.
