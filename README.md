<div align="center">

# CourseHub

**Every online course. One search.**

Courses from Coursera, Udemy, edX, Prometheus, EdEra, Projector and Diia.Osvita in one catalog:<br>
search that forgives typos, prices in hryvnias with their history, comparison and price-drop emails.

**English** · [Українська](README.uk.md)

[![CI](../../actions/workflows/ci.yml/badge.svg?branch=main)](../../actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/levch6/coursehub/badge)](https://scorecard.dev/viewer/?uri=github.com/levch6/coursehub)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=levch6_coursehub&metric=alert_status)](https://sonarcloud.io/summary/overall?id=levch6_coursehub)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-171717)](LICENSE)
![Next.js 16](https://img.shields.io/badge/Next.js-16-171717?logo=nextdotjs&logoColor=white)
![NestJS 12](https://img.shields.io/badge/NestJS-12-171717?logo=nestjs&logoColor=white)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-171717?logo=typescript&logoColor=white)
![PostgreSQL 19](https://img.shields.io/badge/PostgreSQL-19-171717?logo=postgresql&logoColor=white)
![Elasticsearch 9](https://img.shields.io/badge/Elasticsearch-9-171717?logo=elasticsearch&logoColor=white)
![Redis 8](https://img.shields.io/badge/Redis-8-171717?logo=redis&logoColor=white)

[Features](#features) · [Screenshots](#screenshots) · [Architecture](#architecture) · [Project structure](#project-structure) · [Quick start](#quick-start) · [In depth](#in-depth) · [Deployment](#deployment)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/home-en-dark.webp">
  <img src=".github/assets/home-en-light.webp" alt="The CourseHub home page: the mistyped query “pyton” is read as “python” and drawn in ASCII characters" width="100%">
</picture>

</div>

## Features

| Feature                          | What it does                                                                                                                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Search that forgives typos**   | `pyton` finds Python and `програмуваня` finds програмування. English and Ukrainian morphology, suggestions as you type, filters with live counts. If Elasticsearch is down, SQL takes over. |
| **Prices in one currency**       | Every price is converted to hryvnias at the National Bank of Ukraine rate. A price a platform does not publish is shown as unknown, never guessed.                                          |
| **Price history and alerts**     | Each price change becomes a point on the course's chart. When a saved course gets cheaper, an email arrives at once or in a daily or weekly digest, with one-click unsubscribe.             |
| **Side-by-side comparison**      | Up to four courses in one table, with the best values marked. No account needed.                                                                                                            |
| **The same course elsewhere**    | A course found on several platforms links to its other copies, so their terms can be compared.                                                                                              |
| **Two equal languages**          | Ukrainian and English interface, admin panel and emails. Course descriptions are machine-translated, with the original one click away.                                                      |
| **A catalog that updates alone** | Every source has its own nightly schedule. A broken source never damages the catalog or stops the other sources.                                                                            |
| **Admin panel**                  | Sources and their schedules, manual and demo runs, a live console, statistics and errors of every run, category mapping.                                                                    |
| **Privacy by default**           | No analytics, ads or third-party scripts. Guests get no cookies unless they switch the language. Users can delete their account themselves.                                                 |
| **Light and dark themes**        | Black and white, with ASCII as the signature. Works on phones. The catalog and course pages work without JavaScript, and animations respect `prefers-reduced-motion`.                       |

## Screenshots

Taken on the live site; they follow your GitHub theme.

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/search-en-dark.webp">
        <img src=".github/assets/search-en-light.webp" alt="Search results for “pyton” with the typo fixed, filters and their counts">
      </picture>
      <p align="center"><b>Search</b>: typo fixed, filters with counts</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/course-en-dark.webp">
        <img src=".github/assets/course-en-light.webp" alt="A course page with its price in hryvnias and a chart of the price history">
      </picture>
      <p align="center"><b>Course</b>: price in hryvnias and its history</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/compare-en-dark.webp">
        <img src=".github/assets/compare-en-light.webp" alt="Four Python courses from four platforms in a comparison table">
      </picture>
      <p align="center"><b>Comparison</b>: four platforms, best values marked</p>
    </td>
    <td width="50%" valign="top">
      <img src=".github/assets/mobile-en.webp" alt="The home page, search results and a course page on a phone, in light and dark themes">
      <p align="center"><b>On a phone</b>: light and dark</p>
    </td>
  </tr>
</table>

<sub>Course titles, descriptions and covers belong to the platforms and the course authors.</sub>

## Architecture

```mermaid
flowchart LR
  visitor(["Visitor"]) --> caddy

  subgraph coreServer["Core server"]
    caddy["Caddy<br/>TLS"] --> web["web<br/>Next.js"]
    caddy -->|"/api"| api["api<br/>NestJS"]
    web --> api
    api --> pg[("PostgreSQL")]
    api --> es[("Elasticsearch")]
    api --> redis[("Redis<br/>BullMQ")]
    redis <--> worker["worker<br/>NestJS"]
    worker --> pg
    worker --> es
  end

  subgraph scraperServer["Scraper server"]
    scraper["scraper<br/>NestJS"]
  end

  api --> mail(["Email"])
  worker --> mail
  worker --> services(["NBU rates,<br/>Google Translation"])
  redis -->|"scrape"| scraper
  scraper -->|"ingest"| redis
  scraper --> platforms(["Coursera, edX, EdEra,<br/>Projector, Diia.Osvita"])
  scraper --> proxy["Proxy with<br/>a Ukrainian address"]
  proxy --> proxied(["Udemy, Prometheus"])
```

The scraper talks to the core only through two Redis queues over a private network. It has no access to PostgreSQL or Elasticsearch, and its Redis user can use only those queues and the consoles of its runs, so it runs on its own server.

1. **Start.** The core puts a job in the `scrape` queue, on schedule or when an admin clicks "Run now".
2. **Scrape.** The scraper reads the course list and the course pages, then sends courses in batches to the `ingest` queue.
3. **Stage.** The worker normalizes each batch (language, level, duration, price in hryvnias) into a staging table.
4. **Decide.** The catalog changes only after the whole run succeeds. Too many errors, an empty list or a list ten times shorter than the catalog rejects the run.
5. **Publish.** The worker updates the catalog, the price history and the search index, then sends price-drop emails and translates new texts.

Monitoring stands beside it on the core server (Prometheus here is the monitoring tool, not the course platform of the same name):

```mermaid
flowchart LR
  admin(["Owner"]) -->|"SSH tunnel"| grafana["Grafana"]

  subgraph monitoring["Monitoring, closed from outside"]
    grafana --> metrics[("Prometheus<br/>metrics")]
    grafana --> loki[("Loki<br/>logs")]
    alloy["Alloy"] --> loki
  end

  metrics --> apps["api, worker"]
  metrics --> node["node-exporter<br/>the server, containers"]
  alloy --> journal[("system journal<br/>container logs")]
  worker["worker"] -->|"email about failures"| admin
  uptime["Google Cloud<br/>uptime check"] -->|"/health"| site["the site"]
  uptime -->|"email about failures"| admin
```

### Stack

| Part           | Technologies                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| Site           | Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS 4                                    |
| API and worker | NestJS 12, TypeORM 1, BullMQ 6                                                                         |
| Scraper        | NestJS 12, a custom HTTP engine, zod                                                                   |
| Data           | PostgreSQL 19, Elasticsearch 9 with a Ukrainian analyzer, Redis 8                                      |
| Tooling        | TypeScript 6, pnpm workspaces, Vitest, Playwright, oxlint, ESLint, knip, Prettier, prek                |
| Infrastructure | Docker Compose, Caddy, OpenTofu and Ansible on Google Cloud, Prometheus, Loki, Grafana, GitHub Actions |

## Project structure

The main folders:

```text
coursehub/
├── apps/
│   ├── api/                    NestJS: HTTP API and queue worker (APP_ROLE=api | worker | all)
│   │   └── src/
│   │       ├── admin/          sources, runs, category mapping
│   │       ├── alerts/         price-drop notifications, digests, one-click unsubscribe
│   │       ├── auth/ users/    sessions, sign-up, profile, account deletion
│   │       ├── catalog/        courses, price history, comparison, deals
│   │       ├── database/       TypeORM data source, migrations, seed
│   │       ├── metrics/        metrics for Prometheus: requests, queues, syncs, catalog
│   │       ├── normalization/  raw platform data into catalog fields
│   │       ├── ops/            operational alerts by email
│   │       ├── rates/          National Bank of Ukraine exchange rates
│   │       ├── search/         Elasticsearch index and queries, SQL fallback
│   │       ├── sync/           runs: schedules, staging, stop-loss, recovery of lost runs
│   │       ├── translation/    machine translation within a monthly budget
│   │       ├── wishlist/       saved courses
│   │       └── cli/            terminal commands: sync, reindex, translate, make-admin
│   ├── scraper/                NestJS: takes `scrape` jobs, returns batches of courses
│   │   ├── src/
│   │   │   ├── adapters/       one folder per platform, plus a fixture adapter for demo data
│   │   │   └── engine/         HTTP client, robots.txt, adaptive pace, statistics, raw archive
│   │   └── scripts/            what platforms allow from the current IP, raw responses of a run
│   └── web/                    Next.js site and admin panel
│       └── src/
│           ├── app/[lang]/     every page, in both languages
│           ├── components/     interface, ASCII graphics, price chart, admin panel
│           ├── content/        privacy policy, terms of use, page about the bot
│           ├── i18n/           dictionaries and language detection
│           ├── lib/            API clients, formatting, SEO
│           └── proxy.ts        language routing, session renewal, 404 for missing courses
├── packages/
│   └── contracts/              types and constants shared by the api, scraper and web
├── fixtures/                   demo platforms, courses, categories and exchange rates
├── infra/
│   ├── ansible/                server setup and deployment
│   ├── caddy/                  reverse proxy
│   ├── elasticsearch/          image with the Ukrainian analyzer
│   ├── monitoring/             Prometheus, Loki and Alloy settings, Grafana dashboards
│   ├── postgres/               the site's database role, moving to a new major version
│   └── tofu/                   Google Cloud: network, servers, snapshots, monitoring
├── scripts/                    checks for the git hooks and CI
├── .github/                    CI, CodeQL, Scorecard, Dependabot, README screenshots
├── Dockerfile                  api, scraper and web images (one file, three targets)
├── compose.yaml                local PostgreSQL, Redis, Elasticsearch and Mailpit
├── compose.prod.yaml           core server
├── compose.monitoring.yaml     Prometheus, Loki and Grafana beside it
└── compose.scraper.yaml        scraper server
```

## Quick start

You need **Node.js 26**, **pnpm 12** and **Docker** with at least 4 GB of memory for Elasticsearch. The git hooks need [prek](https://prek.j178.dev) and hadolint (`brew install prek hadolint`); changes under `infra/` also need OpenTofu, trivy and ansible-lint (`brew install opentofu trivy ansible-lint`). Use pnpm only: npm refuses to run in this repository (`devEngines`).

```bash
cp .env.example .env
pnpm install
prek install          # git hooks: formatting, lint, types, secrets, commit messages
pnpm infra:up         # PostgreSQL, Redis, Elasticsearch, Mailpit; waits until they are healthy
pnpm db:migrate       # database schema
pnpm db:seed          # demo data: 7 platforms, 271 courses (safe to repeat)
pnpm search:reindex   # search index (the worker also builds it when it is missing)
pnpm dev              # contracts, api + worker, scraper, web
```

| Service                      | Address                           |
| ---------------------------- | --------------------------------- |
| Site                         | http://localhost:3000             |
| Catalog API                  | http://localhost:4000/api/courses |
| Health of the API's services | http://localhost:4000/health      |
| Mailpit (local email)        | http://localhost:8025             |
| Elasticsearch                | http://localhost:9200             |

To open the admin panel, sign up on the site, run `pnpm user:admin <email>` and sign in again. Locally the scraper replays the demo data in `fixtures/` (`SCRAPER_MODE=fixture`) and never contacts the platforms.

<details>
<summary><b>All commands</b></summary>

```bash
# quality
pnpm check                 # format:check, lint, knip, typecheck and unit tests
pnpm test                  # unit tests (api, scraper, web)
pnpm test:integration      # on real PostgreSQL, Elasticsearch and Redis, HTTP tests included
pnpm test:e2e              # browser tests of the running site (after pnpm build, or with pnpm dev)
pnpm lint
pnpm typecheck
pnpm format                # Prettier
pnpm build

# data
pnpm sync prometheus                 # one run; `pnpm dev` must be running
pnpm sync coursera:errors edx        # two runs, the first with simulated failures
pnpm demo:prune                      # remove demo courses of platforms already read live
pnpm search:reindex

# database
pnpm db:revert             # undo the last migration
pnpm db:check              # entities match migrations (after pnpm build)
pnpm --filter @coursehub/api db:generate src/database/migrations/<Name>
pnpm --filter @coursehub/api fixtures:generate

# sources
pnpm check:sources -- --label vm --out sources.json   # what platforms allow from this IP
pnpm raw:pull <platform> [--failed]                   # raw responses of the latest live run

pnpm infra:down            # stop the containers; the data stays in the volumes
```

</details>

## In depth

<details>
<summary><b>Data sources and the scraper</b></summary>

<br>

| Platform    | Where the data comes from                                                                                                  | What it gives                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Coursera    | topic pages from the sitemap (popular courses) and schema.org `Course` on the course page                                  | rating, level, syllabus, instructors, type of access                                          |
| Udemy       | the JSON of category pages and course details that the site itself reads                                                   | price and discount for Ukraine (via a proxy) or for Poland, rating, students                  |
| edX         | the sitemap (largest topics) and schema.org `Course` on the course page                                                    | certificate price, schedule, university, instructors; the language is detected from the texts |
| Projector   | the Next.js data of the catalog page and course pages                                                                      | prices in hryvnias, start date                                                                |
| Diia.Osvita | the Nuxt state of the catalog and series pages (read as data, never executed)                                              | topic, syllabus, experts, duration from ECTS credits                                          |
| EdEra       | the public course list of its LMS (the whole catalog in two requests) and topics from its WordPress site, matched by title | prices in hryvnias, duration, number of students, certificate                                 |
| Prometheus  | the Open edX course list, each course's page on the site and PLUS bundle prices from the public WooCommerce Store API      | topic, duration, language, prices in hryvnias, start date                                     |

The bot introduces itself as `CourseHubBot` and links to the site's `/bot` page. That page explains what the bot reads, how fast, and how to block it. Every adapter uses the same engine (`apps/scraper/src/engine`):

- robots.txt as defined by RFC 9309, `Crawl-delay` included;
- one request at a time per host, with an adaptive pause: never below the source's minimum or `Crawl-delay`, and longer when responses slow down;
- redirects that go through the new host's own robots.txt and pace, and never to an internal address;
- growing pauses between retries of temporary errors, and support for `Retry-After`. A challenge page or a block (401, 403, Cloudflare) stops the source as "Blocked", a status separate from errors;
- a request budget for every run and checks of the data format (zod). A changed format stops the run instead of damaging the catalog;
- statistics for every run in the admin panel: requests by status, pause per host, most common errors, how many courses have each field;
- incremental updates: the course list is read every time. Where prices do not change daily, new courses are read at once and the rest once a week;
- a page that fails three runs in a row is skipped for a week and then tried again. Meanwhile its course is not treated as gone from the platform.

Two sources use their own outbound proxy with a Ukrainian address (`SCRAPER_PROXY_<CODE>`): Prometheus, because it refuses data-center addresses, and Udemy, because its prices depend on the visitor's region. Their pace and robots.txt rules stay the same. The proxy is checked before each run. If it does not answer, Prometheus stops as "unavailable", while Udemy only confirms its course list directly and keeps the prices from the last run through the proxy. If a price arrives in a different currency, the history shown starts over and no price-drop email is sent; the earlier points stay in the database and return with their currency.

Both sources can also live without the proxy. `SCRAPER_PROXY_UDEMY=direct` (`coursehub_scraper_direct` in Ansible) reads Udemy from the server's own address, and its courses say that the price is for Poland. Prometheus is taken off the schedule in the admin panel: its courses stay in the catalog, and the site tells as of which date their prices are.

A platform's first successful live run removes its demo courses. `pnpm demo:prune` does this for all platforms at once.

</details>

<details>
<summary><b>Synchronization and demo scenarios</b></summary>

<br>

An error in one course (no title, an unknown currency, a duplicate in the list) is recorded for that course and does not stop the run; the stop-loss decides about the run as a whole. A course missing from three successful runs in a row is hidden as stale, not deleted. It can still be opened by its link and from saved courses, marked as no longer tracked. Runs that could not read the whole course list mark no course as missing.

When a field (the price, the language, the rating) disappears from many courses of a platform at once, the source has changed, not the courses. The catalog then keeps the known values, the run names the field, and the owner gets an email.

If a platform has more courses than the source's limit, the catalog holds its current first N courses. A course that falls outside the limit is hidden in the same way, and the run's message names both possible reasons.

Scheduled runs are skipped while the scraper is offline (no heartbeat), so full scans do not pile up in the queue; manual runs are queued. If the scraper dies during a run, the run is closed as failed, not resumed halfway. Every 15 minutes the worker also checks open runs against the queue and closes the lost ones. Exchange rates are updated every day at 16:00 Kyiv time and when the worker starts.

The `FixtureAdapter` can imitate the behaviour of a real source. Use `pnpm sync <platform>:<scenario>` or the scenario panel on the source's page in the admin panel. With a live scraper, scenarios are available only for platforms on demo data.

| Scenario     | What happens                             | Expected result                                   |
| ------------ | ---------------------------------------- | ------------------------------------------------- |
| `price-drop` | every third paid course gets 30% cheaper | `ok`, new points in the price history             |
| `errors`     | 40% of course pages answer with an error | `failed` (stop-loss above 30%), catalog untouched |
| `empty`      | the course list is empty                 | `failed`, catalog untouched                       |
| `shrink`     | the list has only 5% of the courses      | `failed`, catalog untouched                       |

</details>

<details>
<summary><b>Search</b></summary>

<br>

`GET /api/search` runs on Elasticsearch:

- fuzzy matching, with exact words ranked above corrected ones;
- English and Ukrainian analyzers;
- queries whose words come from different fields (`python coursera`, `python кпі`);
- filters, sorting and facet counts for the current query.

Courses of switched-off sources do not appear in results or counts. `GET /api/search/suggest?q=` suggests courses, institutions and platforms as you type.

If Elasticsearch is down or takes longer than 1.5 seconds, search switches to SQL (`degraded: true`) and the site keeps working. A full rebuild (`pnpm search:reindex`) fills a new index and then points the `courses` alias at it, so search never stops.

</details>

<details>
<summary><b>Languages and machine translation</b></summary>

<br>

Every page, the admin panel included, has a language prefix: `/ua/...` or `/en/...`. An address without one leads to the visitor's language:

1. the language chosen with the switch (the `chosen_lang` cookie);
2. otherwise by the country of the IP address: Ukrainian for Ukraine, English for the rest of the world;
3. without a country database (`GEOIP_COUNTRY_DB` is empty, as in local runs), the browser's languages decide.

The country comes from a local copy of DB-IP "IP to Country Lite" (CC BY 4.0, with a link in the footer), so the address is never sent to anyone. The deployment checks the file against the SHA-1 published by DB-IP.

Interface texts are in `apps/web/src/i18n/messages`. The English dictionary is typed by the Ukrainian one, so a missing translation breaks the build. Run messages and API errors arrive in Ukrainian, and the English site translates them with pattern tables (`run-messages.ts`, `api-errors.ts`). Emails use the language chosen in the profile.

Google Cloud Translation translates:

- English descriptions into Ukrainian, and Ukrainian ones into English;
- descriptions in other languages into both;
- Ukrainian titles into English. The English site shows the translation, with the original on the course page; the Ukrainian site keeps the platforms' titles.

Only new or changed texts are sent (a SHA-256 of the original is stored), up to `TRANSLATE_MONTHLY_CHARS` characters a month. If a platform labelled a course with the wrong language and its text is already in the target language, it is not shown as a translation. Search indexes translations too. Without `GOOGLE_TRANSLATE_API_KEY` translation is off.

</details>

<details>
<summary><b>Topics and duplicates</b></summary>

<br>

Platform categories ("Data Science" on Coursera, "Development" on Udemy, "Програмування" on Prometheus) map to one topic tree (`fixtures/categories.json`, `fixtures/category-map.json`, the `platform_category_map` table). A course with no known category goes to "Other", and admins see the unmapped names. Filtering by a topic includes its subtopics; choosing a topic together with one of its subtopics narrows the results to the subtopic.

The same course on several platforms (an exact match of the normalized title and instructors) is not hidden. Its page links to the other copies so that their terms can be compared.

</details>

<details>
<summary><b>Accounts and security</b></summary>

<br>

Guests can search and compare. Signing in is needed only to follow a price: a dialog opens, and the action continues after sign-in. An account includes a password reset by email, a profile with the email frequency and language, saved courses, and deletion by the user (the password is asked again).

- **Sessions.** An access JWT (15 minutes) and a refresh JWT are stored in `httpOnly`, `SameSite=Lax` cookies. With "Remember me" the refresh token lasts 30 days; otherwise until the browser closes, for a day at most. Every renewal issues a new pair, and Redis remembers used refresh tokens. If a used token appears again after a 30-second window for parallel requests, it may have been stolen, so all of the user's sessions end. Signing out revokes the session's refresh token. Changing or resetting the password ends all other sessions. After a revocation, an access token that is still valid works for at most 15 more minutes.
- **Passwords.** Stored only as bcrypt hashes (cost 12, up to 72 bytes, which is 36 Cyrillic letters). A reset token works once, for one hour, and is stored as a hash.
- **Requests from other sites.** Requests that change data are rejected by their `Sec-Fetch-Site` and `Origin` headers, on top of `SameSite=Lax`.
- **Rate limits.** Every API route accepts 120 requests a minute from one IP address. Stricter limits cover sign-up and sign-in (10), password resets (3), and password changes and account deletion (5, also counted per account). From any number of IP addresses, one account accepts 50 sign-in attempts an hour, and one mailbox gets a reset letter at most every 5 minutes and 5 a day. The site's own server-side rendering is not counted.
- **Headers.** Pages have a Content-Security-Policy that allows resources from the site itself only.

</details>

<details>
<summary><b>Price history and alerts</b></summary>

<br>

A price point is saved when the platform changes its price; a change in the exchange rate alone does not count. Course pages and saved courses show a chart of the price history and a table of its values.

After every run the worker checks saved courses. If a course costs less than when it was saved, and this price has not been reported yet, a notification is created. The email is sent at once, in a daily digest (9:00) or in a weekly one (Monday, 9:00), as set in the profile. Emails support one-click unsubscribe in mail apps (RFC 8058). A course that is removed and saved again is tracked from its new price.

To try it locally, save a Udemy course, run `pnpm sync udemy:price-drop` and open Mailpit (http://localhost:8025).

</details>

<details>
<summary><b>Admin panel and monitoring</b></summary>

<br>

The admin panel (`/ua/admin`, `/en/admin`) has:

- a dashboard: courses, active sources, errors in the last 24 hours, the latest successful run and the state of the scraper;
- sources, each with a cron schedule (Kyiv time), a course limit and a "Run now" button. A source that is switched off disappears from the catalog and search at once;
- a demo run on every source's page: a few courses (10 by default, up to 50) read afresh and written to the catalog, while the platform's other courses stay as they are;
- a log of runs with their statistics and the errors of individual courses;
- a console for every run, updated every second while it goes on: each request with its status, time, size and pause, each course read, every batch, the core's price conversions and how the run closed. Both the scraper and the core write it to a Redis stream per run (the last 2,000 lines, kept for 7 days); the page words it in its own language;
- mapping of unmapped categories.

Every 15 minutes the worker looks for failed, blocked or missing scheduled runs, a silent scraper, course lists that stay incomplete, fields a platform has stopped giving, full disks, old backups and outdated exchange rates. It emails problems to `ALERT_EMAIL`: a one-off problem once, a lasting one once a day. If the address is empty, problems are only logged. An uptime check in Google Cloud watches the site and its certificate from outside.

Prometheus and Grafana keep the history: dashboards show the servers and containers, the API and the queues, and the sources, including the share of courses that have each field, so a field a platform stops giving stands out at once. The containers' logs are beside the graphs: Alloy reads them from the system journal and Loki keeps them for 13 days, searchable by container, level and text. None of it is public. Grafana listens only on the server's own address `127.0.0.1` and is opened through an SSH tunnel; it can reach Prometheus and Loki but not the site's services, and Prometheus can reach only the metrics, not the database, the cache or the internet. Metrics hold route patterns (`/api/courses/:id`), never addresses, search queries or anything about visitors.

</details>

<details>
<summary><b>Search engines</b></summary>

<br>

`robots.txt`, a bilingual `sitemap.xml` with all public pages and courses, canonical and hreflang links, and schema.org `Course` markup on course pages. Sign-in, personal and admin pages are marked `noindex`. The page of a missing course returns a real 404.

</details>

## Deployment

There are two Docker Compose stacks on two servers, connected only by Redis over a private network (the cloud provider's internal network, Tailscale or WireGuard). Application containers run without root or Linux capabilities, on a read-only file system. The site can reach only the API; the database, Redis and Elasticsearch are on an internal network without access to the internet.

The project's servers are created with OpenTofu and configured with Ansible; see [`infra/README.md`](infra/README.md) (in Ukrainian). Ansible deploys a commit only after its CI has passed. The stacks can also be started by hand.

<details>
<summary><b>Core server by hand</b></summary>

<br>

Ubuntu LTS with 2 vCPUs, 4 GB of memory (Elasticsearch takes up to 1.5 GB, 768 MB of it heap) and Docker with Compose:

```bash
git clone <repo> coursehub && cd coursehub
cp .env.production.example .env      # domain, passwords, JWT secrets, SMTP (the file explains how to generate them)
# Elasticsearch needs more memory map areas than Ubuntu allows by default
sudo sysctl -w vm.max_map_count=262144 && echo 'vm.max_map_count=262144' | sudo tee /etc/sysctl.d/99-elasticsearch.conf
docker compose -f compose.prod.yaml up -d --build
# demo data (optional), the search index and the first admin:
docker compose -f compose.prod.yaml run --rm api node dist/database/seed.js
docker compose -f compose.prod.yaml run --rm api node dist/cli/search-reindex.js
docker compose -f compose.prod.yaml run --rm api node dist/cli/make-admin.js <email>
```

- **Secrets.** Generate the PostgreSQL and Redis passwords with `openssl rand -hex 32`. They go into connection URLs as they are, and the `/` found in base64 breaks a URL. The site has its own database role without rights over the server; the superuser's password is only for the server and the backups. Redis has two passwords: `REDIS_PASSWORD` for the core and `REDIS_SCRAPER_PASSWORD` for the scraper, whose rights are in `infra/redis/scraper.acl`. The API and the scraper check these URLs at startup. In production the API also refuses weak or identical JWT secrets. `APP_URL` is built from `DOMAIN`.
- **TLS and migrations.** Caddy gets a certificate for `DOMAIN` and adds HSTS and basic security headers. A one-off `migrate` service applies migrations before `api` and `worker` start.
- **Backups.** Every night at 00:30 UTC `backup` runs `pg_dump` into `./backups` and keeps the dumps for 7 days. Each dump is first written to a `.tmp` file, so a failed one never replaces a good one; failures appear in `docker compose -f compose.prod.yaml logs backup`. Dumps are stored on the same disk as the database, so copy them off the server. In the project's cloud, a disk snapshot taken half an hour later does this, and `ansible-playbook jobs.yml --tags restore-test` checks that the newest dump can be restored.
- **Logs and memory.** Containers log to the system journal, so logs survive a new deployment. Ansible limits the journal to 1 GB and 13 days; without it, set the limits in `journald.conf`. Every service has a memory limit.
- **Monitoring.** Point an uptime monitor at `https://<domain>/health`. `docker compose -f compose.prod.yaml ps` shows which services are healthy. For graphs and logs, run `docker compose -f compose.monitoring.yaml up -d` after the main stack (its limits add up to 1.6 GB of memory, so take a server with 8 GB), open a tunnel with `ssh -N -L 3001:127.0.0.1:3001 <server>` and go to `http://localhost:3001` (user `admin`, password `GRAFANA_ADMIN_PASSWORD`). The use of each container comes from a small service that Ansible installs (`infra/ansible/roles/coursehub_monitoring`). Logs are read from `/var/log/journal`; if the `systemd-journal` group of the server is not 999, set `JOURNAL_GID`.
- **Updates.** Run `git pull && docker compose -f compose.prod.yaml up -d --build`. Building the images takes 1–2 GB of memory, so a 4 GB server needs 2–4 GB of swap. A new major version of PostgreSQL does not open the old one's data: build the images, run `infra/postgres/upgrade.sh`, then `up`. The script copies the data into the new version, compares every table and keeps the old data; on a failure the site starts again as it was.

</details>

<details>
<summary><b>Scraper server by hand</b></summary>

<br>

```bash
cp .env.scraper.example .env         # REDIS_URL: REDIS_SCRAPER_PASSWORD and the core server's private IP
docker compose -f compose.scraper.yaml up -d --build
```

On the core server set `REDIS_PUBLISH` to its private IP, never to a public interface. With `SCRAPER_MODE=live` (the default in `compose.scraper.yaml`), platforms that have a live adapter are read from their sites and the rest replay demo data. Restart the scraper only when no run is open: an interrupted run is closed as failed.

</details>

## Quality

- **Tests.** Unit tests cover the logic, and integration tests run on real PostgreSQL, Elasticsearch and Redis, with HTTP tests of the whole API. Adapters are tested on saved page samples, without the network. Property-based tests ([fast-check](https://fast-check.dev)) feed thousands of generated inputs to the code that handles what comes from outside: robots.txt rules, the course normalizer and the redirect after login. Browser tests ([Playwright](https://playwright.dev)) run the built site against the built API on a seeded database: search, course pages, 404 statuses, the language and theme switches, signing up from the save button, the saved list and deleting the account. On twelve pages in both themes, the 404 included, they also run the WCAG 2.2 AA checks of [axe](https://github.com/dequelabs/axe-core), and every test fails on a script error in the page. CI measures the coverage of every package, shows it in the run's summary and fails when it drops below the floor set for each.
- **CI.** GitHub Actions checks known vulnerabilities, formatting, lint (with type information: floating promises, unsafe `any`, misused async callbacks, conditions that can never change), unused files, exports and dependencies ([knip](https://knip.dev)) and strict types, where a read from an array or a record may find nothing (`noUncheckedIndexedAccess`), then runs the tests, the build, the migration check and the browser tests, and builds the three Docker images. It also checks the Dockerfile, the Compose files and the infrastructure code. The first job finds what has changed and runs only the checks needed, side by side; changes only to Markdown files or README screenshots run nothing else. On `main`, CI also puts the production images into a private registry, and the project's servers run exactly those: each image is named after the content it is built from, so it is built once, and CI signs in with GitHub's own short-lived token instead of a stored key (`infra/tofu/images.tf`).
- **Security scanning.** CodeQL analyses the code and the workflows with the extended security queries, GitHub secret scanning blocks a push with a secret, Dependabot watches for vulnerable dependencies, trivy scans the production images every week, SonarQube Cloud checks reliability, security and maintainability on every push, and OpenSSF Scorecard rates the repository's supply-chain practices (both badges above). Vulnerabilities are reported privately, as [SECURITY.md](SECURITY.md) describes.
- **Dependencies.** Actions and images are pinned by SHA or digest. Dependabot proposes updates once a month, after the releases are at least a week old; security fixes come at once.
- **Git hooks.** Before each commit, prek checks formatting, lint, types, secrets and the commit message.

## License

CourseHub is free software, © 2026 levch6, under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`). You may use, study, change and share it. If you run a changed version as a network service, you must offer its users the source code of that version under the same licence.

The licence does not cover what belongs to others: the platforms' pages and API responses saved as test samples (`apps/scraper/src/adapters/*/samples/`) and the course titles, descriptions, covers and trademarks seen in the screenshots (`.github/assets/`) belong to the platforms and the course authors. Dependencies keep their own licences.
