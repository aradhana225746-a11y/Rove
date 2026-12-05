# Rove

**A personal opportunity scout for students.** Discover scholarships, internships, research programmes and other academic opportunities from original sources, without manually monitoring dozens of websites.

Built for Homingo Hack Days. The shared discovery worker collects leads, checks source legitimacy and extracts structured records; each student's browser remembers their preferences and bookmarks. No account, separate AI subscription, or per-visitor inference is required.

## What it does

- Personalised recommendations based on academic level, discipline, graduation year, nationality, residence, funding and interests.
- Discover, Explore all, Closing soon, Newly added and Saved views, with search, category filters, original-source links and a responsive details dialog.
- Fourteen supported categories, including internships, scholarships, fellowships, exchanges, open-source programmes, competitions and grants. Actual coverage depends on discovered opportunities.
- Public Google Alerts RSS feeds configured privately by the operator, Opportunities Corners RSS leads, Olostep search, nine predefined official programme pages and nine public Greenhouse employer boards.
- Olostep structured extraction with local evidence and application-link checks; direct parsers handle known sources without inference charges.

## Architecture

```mermaid
flowchart TD
  A[Google Alerts RSS] --> Q[Discovery queue]
  B[Opportunities Corners RSS] --> Q
  C[Olostep search] --> Q
  Q --> V[Official source review]
  V --> F[Fetch approved public page]
  F --> X[Olostep structured extraction]
  X --> E[Evidence and link checks]
  D[Known programme parsers] --> E
  G[Public employer boards] --> E
  E --> S[(SQLite)]
  S --> API[Read-only matching API]
  API --> U[Next.js dashboard]
  P[Browser-local profile and bookmarks] --> U
```

Source approval is automated when independent registry ownership and matching institutional branding agree. Ambiguous publishers remain pending for manual review; third-party leads cannot establish legitimacy alone. Third-party feeds supply leads, not authoritative records. Curated Opportunities Corners leads receive higher queue priority. A conservative keyword filter skips clearly unrelated Google Alerts (e.g. surf warnings, racing and crypto bonuses) unless academic signals are present. Unknown or ambiguous titles remain eligible for review; relevance ranking never replaces source validation. Manually discarded URLs have a seven-day cooldown for ordinary search and alert leads; a new curated lead can still be reviewed. Structured extraction can be inaccurate even when quoted evidence exists. Eligibility with unresolved requirements stays unconfirmed rather than becoming a mandatory exclusion. Applications are completed on external official sites, never submitted by this app.

## Technology

Next.js, React, TypeScript, Node.js 24, SQLite (node:sqlite, WAL), Cheerio, Olostep Search and Scrapes with llm_extract, browser localStorage, host cron and flock. ChatGPT assisted implementation and testing. Olostep provides managed extraction; the app does not select or claim a specific underlying model. An optional OpenAI-compatible API adapter remains available.

## Quick start

Requires Node.js 24 or later and npm.

```sh
npm ci
npm test
npm run dev
```

Open http://localhost:3000. Discover opens by default; populate the dashboard with real listings using the discovery command below.

To discover real public listings, copy .env.example to .env, configure integrations as needed, and run:

```sh
node --env-file-if-exists=.env scripts/discover.mjs --search
```

Without API credentials, known programme parsers and public employer boards still run. Fresh deployments start with their own database; manually reviewed production records are not bundled into the repository.

| Setting | Purpose |
| --- | --- |
| RADAR_DB | SQLite location; defaults to ./data/radar.sqlite |
| OLOSTEP_API_KEY | Optional search and structured extraction credential |
| RADAR_EXTRACTION_PROVIDER | olostep (default) or api |
| RADAR_ALERT_FEEDS | Optional comma-separated Google Alerts RSS URLs |
| LLM_BASE_URL, LLM_MODEL, LLM_API_KEY | Only for the alternative supported model API |

Create or edit alerts at https://www.google.com/alerts, select RSS feed delivery and copy the feed links into the ignored local .env. Use npm run alerts:check to test connectivity. Never publish private RSS links or credentials. No Gmail runtime access is required.

## Operations and cost controls

```sh
npm run sources -- list
npm run sources -- approve exact.host "Organisation"
npm run sources -- reject exact.host "Organisation"
```

Approve exact hosts only after verifying ownership and the intended public opportunity page. Rejected hosts are excluded. Unapproved candidates remain queued; provider failures are retried with backoff. Private management links and sensitive query parameters are excluded from candidate ingestion.

A scheduled run every six hours refreshes supported sources, retires obvious unrelated/test/social leads, expires passed deadlines (including date-only deadlines at midnight IST), and reports SQLite integrity, source validity, exact duplicates and stale records. Known parsers re-evaluate date-dependent status even when HTML is unchanged. Unfamiliar hosts are checked automatically: exact Research Organization Registry domain ownership plus matching page branding is required for auto-approval. Ambiguous sources remain pending; clear irrelevant URLs are retired. All direct source fetches resolve and pin public IPv4 addresses, validate TLS, and restrict redirects to exact approved hosts. No logo images are downloaded or treated as proof. GitHub CI runs tests and a production build on code changes, not on a recurring timer. Search is limited to three attempts per UTC day and Olostep extraction to five attempts, including failures. The alternative API has a ten-attempt extraction limit. Identical page content avoids unnecessary extraction. Known-source parsers and employer feeds do not consume Olostep credits. A live Olostep structured extraction was tested; the complete scheduled search-and-extract cycle still needs verification after the daily limit resets.

## Deployment

```sh
npm ci
npm run build
npm start -- -H 127.0.0.1 -p 39128
```

Alternatively use docker compose up -d --build to run the web app on the same loopback port. Persist the data directory. The discovery worker runs separately and must use the same SQLite file.

On Linux, configure a host cron job from the project directory:

```cron
17 */6 * * * cd /path/to/rove && /usr/bin/flock -n data/discover.lock /usr/bin/node --env-file-if-exists=.env scripts/discover.mjs --search >> data/discovery.log 2>&1
```

Create the data directory first and adjust paths for your installation. Use a durable service manager or the supplied ensure-web.sh fallback for the web process. Expose only the loopback web port through an authorised HTTPS reverse proxy or tunnel. A Cloudflare Quick Tunnel is suitable for a temporary demo, not permanent hosting. Tailscale Funnel requires the server administrator to enable public access.

## Privacy and limitations

- Preferences and bookmarks persist in the same browser, not across devices. Preferences are submitted to the server for SQL filtering, not saved as user accounts. Avoid entering sensitive information.
- The public API is read-only, parameterized and limited to 16 KB request bodies. Browser security headers reduce framing and content-sniffing risks.
- Missing eligibility constraints remain unknown. Institutional enrolment and other complex eligibility conditions may require checking the original page.
- Dates without a confirmed timezone are shown as date-only. Stale open records become unconfirmed after 48 hours. Manual snapshots require manual review if the source changes.
- The source allowlist is deliberately conservative; blocked pages, incomplete results and unreviewed publishers reduce coverage. Source checking and extraction are not guarantees of accuracy.
- No real student profiles, private alert URLs, database files or production secrets belong in the public repository.
- The historical experimental Antigravity adapter is not used by the scheduled worker. Consumer coding subscriptions must not be repurposed as inference backends.

## Verification

```sh
npm test
npm run build
npm audit --omit=dev
```

Tests cover profile filtering, stale/expired records, source allowlists, deduplication, alert parsing, employer snapshots, search limits, evidence validation and Olostep response handling. Live deployment checks cover read-only access, invalid/oversized requests, private-file exposure and the redesigned dashboard. These checks are not a full penetration test.


### Automatic deployment (Rose VM)

The pull-based deployment checks GitHub every five minutes. It deploys only the current main commit with a successful CI push run. The repository is public, so both GitHub API reads and Git fetch use anonymous access; no deployment token or inbound port is needed.

The deploy script stages the commit, installs locked dependencies, runs tests and builds before switching the running application. It preserves `.env` and `data/`, coordinates with the discovery lock, checks the local web page and API after restarting, and attempts code/build rollback on failed health checks. It does not roll back database schema changes: changes requiring irreversible migrations must be deployed separately. Failed CI, API access errors, a dirty checkout or running discovery defer deployment. Review `data/deploy.log` for outcomes. If the repository becomes private again, anonymous deployment will stop safely.

### Application tools

The Saved tab includes a browser-local application tracker (Saved, Applying, Applied, Accepted, Rejected). Existing bookmarks migrate automatically. Deadline countdowns use Indian calendar days and label unknown times/status conservatively. Exact deadlines export to Google Calendar or .ics as a one-minute marker starting at the deadline; date-only deadlines export as all-day entries. The eligibility breakdown compares only recorded structured constraints, not full official eligibility. No account or additional service is required.

Source verification uses the free ROR API, checks at most eight pending hosts per discovery cycle, records evidence and a retry interval in SQLite, and never overrides a manual rejection. Unregistered publishers can supply links to candidate official pages, but cannot publish solely on their own claims. Publication still requires the existing extraction and evidence validation.

### IEEE and conference travel funding

The six-hour discovery worker checks the IEEE Students opportunities directory, official travel-grant RSS and the public Benefits Explorer verified-link endpoint at most once per 24 hours after a successful read. These sources provide leads only: the normal exact-host approval, evidence checks and extraction budgets still apply. Explorer sample records, contributor details and raw API responses are not stored. Direct parsers refresh IEEE WIE, ACM India–IARCS and ANRF travel support using their official pages without inference credits. The existing Conferences and travel grants category is reused. Programme-specific deadlines or eligibility not verified remain unconfirmed; the source page is the authoritative application reference.
