# Opportunity Radar

Homingo Hack Days MVP: a public, source-validated opportunity directory with persistent, editable academic profiles. The browser stores profile preferences; the API filters and paginates a shared SQLite database. No account, per-visitor AI call, n8n, Redis or PostgreSQL.

## Run locally
Node.js 24+ required.
```sh
npm install
npm test
npm run seed
npm run dev
```
Open http://localhost:3000. Enable **Demo data** to view synthetic examples. Live records are empty until ingestion is connected. No genuine opening is claimed by demo fixtures.

## Current implementation
- Profile onboarding and localStorage persistence; edit or explore all.
- Server-side parameterized SQL matching and pagination; explicit eligibility conflicts are excluded, missing constraints are retained.
- SQLite schema for opportunities, trusted source hosts and processed URLs; exact HTTPS source-host validation helper.
- Synthetic fixtures and automated unit tests.
- Dockerfile; persist /app/data using a volume.

## Next milestone
Implement a single scheduled ingestion script: Google Alerts/RSS + rotating category searches + official sources; deduplicate candidate URLs, retrieve public pages, use one structured LLM extraction, and publish only after source legitimacy is established. Distinguish current applications, historical announcements and unknown status. Store original eligibility text, official application URL, date/timezone evidence and last checked timestamp. Use explicit source review for new domains, never infer legitimacy solely from .edu or an LLM. Do not let webpages issue tool instructions. Recheck known sources and update records. Use UTC ISO timestamps for confirmed deadline instants; leave uncertain dates unset. Do not commit API keys, personal mail, RSS tokens or real student profiles.

Profiles persist in the same browser, not across devices; users can clear or edit them. Academic details are self-reported. No automatic eligibility guarantee. No live API integration or deployment in this initial milestone.

