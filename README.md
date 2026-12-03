# Opportunity Radar

Homingo Hack Days MVP: a public, source-validated opportunity directory with persistent, editable academic profiles. The browser stores profile preferences; the API filters and paginates a shared SQLite database. No account, per-visitor AI call, n8n, Redis or PostgreSQL.

## Run locally
Node.js 24+ required. AI assistance: ChatGPT; optional configurable OpenAI-compatible LLM and Olostep search.
```sh
npm install
npm test
npm run seed
npm run dev
```
Open http://localhost:3000. Enable **Demo data** to view synthetic examples. Run npm run discover to fetch supported public official listings. No genuine opening is claimed by demo fixtures.

## Current implementation
- Profile onboarding and localStorage persistence; edit or explore all.
- Server-side parameterized SQL matching and pagination; explicit eligibility conflicts are excluded, missing constraints are retained.
- SQLite schema for opportunities, trusted source hosts and processed URLs; exact HTTPS source-host validation helper.
- Synthetic fixtures and automated unit tests.
- Dockerfile; persist /app/data using a volume.

## Discovery pipeline
The discovery script supports Google Alerts/RSS + rotating category searches + official sources; deduplicate candidate URLs, retrieve public pages, use one structured LLM extraction, and publish only after source legitimacy is established. Distinguish current applications, historical announcements and unknown status. Store original eligibility text, official application URL, date/timezone evidence and last checked timestamp. Use explicit source review for new domains, never infer legitimacy solely from .edu or an LLM. Do not let webpages issue tool instructions. Recheck known sources and update records. Use UTC ISO timestamps for confirmed deadline instants; leave uncertain dates unset. Do not commit API keys, personal mail, RSS tokens or real student profiles.

Profiles persist in the same browser, not across devices; users can clear or edit them. Academic details are self-reported. No automatic eligibility guarantee. The CERN, OIST, ETH, ISTA and KAUST official source adapters work without paid API keys. Optional integrations require the operator to set the ignored local .env file; they have not been tested against live credentials. Unapproved discovery domains stay private pending review. The current allowlist is deliberately conservative. Unknown application status is explicitly labeled.


### Run discovery
```sh
node --env-file-if-exists=.env scripts/discover.mjs --search
```
Set RADAR_ALERT_FEEDS to comma-separated Google Alerts Atom feed URLs (not mail bodies), plus OLOSTEP_API_KEY and LLM_BASE_URL/LLM_MODEL/LLM_API_KEY for broad discovery. With no keys the public source adapters still run. Unknown hosts are queued for review rather than automatically trusted. Review pending_sources in SQLite and approve exact verified domains in sources.

### Local deployment
```sh
docker compose up -d --build
```
The service listens on 127.0.0.1:39128; attach an HTTPS reverse proxy to expose it publicly. A host cron job can run discovery with flock every six hours. Search runs at most once per day after a successful three-query batch. Optional one-time sanitized public alert URLs may be imported as a JSON array in ignored data/alert-links.json.

The source adapters now also cover NIT Calicut RCAI, Euroculture and RESCO. Date-only and month-only deadline information is displayed without invented times. Open records not rechecked within 48 hours display as unconfirmed. Unapproved candidate URLs are queued for manual domain review; the optional LLM is required for general extraction. The public API limits request bodies to 16 KB.

### Key-free continuous employer discovery
Nine verified Greenhouse employer boards are monitored via their public GET API. Only student programme/internship titles are accepted, and URLs are restricted to each verified employer tenant. Complete snapshots close removed jobs; failed/incomplete snapshots retain previous data. Explicit title-level eligibility is matched; other requirements remain unconfirmed. No application submission or candidate data is used.

### Source review and discovery budget
Search attempts are capped at three per UTC day, including failed requests. Each result is saved to a durable queue before extraction. Unknown hosts await review; approved candidates are retried with backoff on transient errors. Use npm run sources -- list, npm run sources -- approve exact.host "Organisation", or npm run sources -- reject exact.host "Organisation". Confirm the domain belongs to a legitimate publisher before approval. Rejected domains are not fetched or shown. Private alert-management links and token-bearing URLs are excluded.

### Scheduled model extraction
Default: RADAR_EXTRACTION_PROVIDER=olostep uses the existing OLOSTEP_API_KEY for structured extraction via /v1/scrapes. Only directly fetched, approved public pages are sent by URL; extracted evidence and links are checked against the independently fetched page. Optional RADAR_EXTRACTION_PROVIDER=api uses LLM_BASE_URL, LLM_MODEL and LLM_API_KEY. No separate model key is needed for Olostep. Manual snapshots are not overwritten by generic extraction. The experimental Antigravity CLI is not used by the worker: consumer subscription credentials must not be repurposed as an inference backend. See https://antigravity.google/terms. Direct-source adapters, job boards, feeds and search remain available without a model API. Search diagnostics record only sanitized failure codes, never request bodies, credentials or provider error text. At most three search attempts and five Olostep extraction attempts (ten for the optional model API) are allowed per UTC day, including failures.

### Google Alerts (no mailbox credentials)
At https://www.google.com/alerts, edit or create an alert and choose RSS feed as its delivery option. Copy the generated RSS link directly into the server-local .env as RADAR_ALERT_FEEDS (comma-separated for multiple feeds, maximum 25). Keep these private URLs out of GitHub, chat and public data. Run npm run alerts:check to verify feed accessibility; output contains counts only. Existing email delivery can be preserved by creating a separate RSS alert if needed. The scheduled worker reads feeds, unwraps regional Google redirects, removes management and sensitive links, and queues public destination URLs. Unapproved hosts are never extracted or published; the official-source and AI validation gates are shared with normal search. No raw email content or RSS URLs are persisted in SQLite. The Gmail connector is not a permanent runtime credential for this application.

### Personalised matching
Profiles remain browser-local. The feed excludes conflicts with explicitly stated mandatory constraints, prioritises open listings and matching criteria, and uses title-based discipline clues only for ranking, not eligibility exclusions. Funding and location preferences retain unknown values. Match counts describe only stated criteria and do not guarantee eligibility. Country selections use ISO country codes; alternative citizenship/residency paths remain in human-readable eligibility text. Explore all bypasses profile filters.

### Dashboard and additional publisher leads
The dashboard supports search, category filters, For you, Explore all, Closing soon (7 days), Newly added (7 days), and up to 200 browser-local bookmarks, including closed opportunities. Existing records without a known first discovery date are not misleadingly marked new. The Opportunities Corners public RSS feed is polled by the existing worker; external application links from articles enter the normal source review queue. The publisher is never an approved primary opportunity source, and no Instagram account or browser session is required.
