CREATE EXTENSION IF NOT EXISTS vector;
CREATE SCHEMA IF NOT EXISTS rove;
CREATE TABLE IF NOT EXISTS rove.sources (
      host TEXT PRIMARY KEY, organisation TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1
    );
CREATE TABLE IF NOT EXISTS rove.opportunities (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, organisation TEXT NOT NULL, category TEXT NOT NULL,
      cycle TEXT NOT NULL, country TEXT, remote INTEGER, funding TEXT, deadline TEXT, apply_url TEXT,
      source_url TEXT NOT NULL, last_checked TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('open','upcoming','closed','unknown')),
      source_valid INTEGER NOT NULL DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0,
      nationalities TEXT, residences TEXT, levels TEXT, years TEXT, fields TEXT, graduation_years TEXT,
      eligibility TEXT, summary TEXT
    , deadline_evidence TEXT, deadline_label TEXT, deadline_date TEXT, board_key TEXT, location_label TEXT, first_seen TEXT, announced_date TEXT);
CREATE TABLE IF NOT EXISTS rove.processed_urls (url TEXT PRIMARY KEY, content_hash TEXT, checked_at TEXT NOT NULL, result TEXT);
CREATE TABLE IF NOT EXISTS rove.source_snapshots(hash TEXT PRIMARY KEY,url TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rove.document_chunks(id TEXT PRIMARY KEY,opportunity_id TEXT NOT NULL,snapshot TEXT NOT NULL,passage TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rove.crawl_runs(started_at TEXT PRIMARY KEY,finished_at TEXT,report TEXT);
CREATE TABLE IF NOT EXISTS rove.opportunity_history(id TEXT PRIMARY KEY,opportunity_id TEXT,changed_at TEXT,status TEXT,deadline TEXT);
CREATE TABLE IF NOT EXISTS rove.pending_sources(host TEXT PRIMARY KEY, first_seen TEXT NOT NULL,last_seen TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rove.discovery_queue(url TEXT PRIMARY KEY,host TEXT NOT NULL,first_seen TEXT NOT NULL,last_seen TEXT NOT NULL, next_attempt TEXT, attempts INTEGER NOT NULL DEFAULT 0, origin TEXT, priority INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS rove.search_attempts(day TEXT NOT NULL,category TEXT NOT NULL,success INTEGER NOT NULL DEFAULT 0, failure TEXT,PRIMARY KEY(day,category));
CREATE TABLE IF NOT EXISTS rove.extraction_attempts(day TEXT NOT NULL,url TEXT NOT NULL,success INTEGER NOT NULL DEFAULT 0,tokens INTEGER, credits INTEGER,PRIMARY KEY(day,url));
CREATE TABLE IF NOT EXISTS rove.source_reviews(host TEXT PRIMARY KEY,decision TEXT NOT NULL,reason TEXT NOT NULL,registry_id TEXT,checked_at TEXT NOT NULL,next_check TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rove.revision(singleton boolean PRIMARY KEY CHECK(singleton), version bigint NOT NULL);
INSERT INTO rove.revision VALUES(true,0) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS rove.embeddings(chunk_id text PRIMARY KEY REFERENCES rove.document_chunks(id) ON DELETE CASCADE, model text NOT NULL, embedding vector NOT NULL);
CREATE INDEX IF NOT EXISTS passage_search ON rove.document_chunks USING gin(to_tsvector('english',passage));
CREATE INDEX IF NOT EXISTS chunk_listing ON rove.document_chunks(opportunity_id);
CREATE INDEX IF NOT EXISTS opportunity_feed ON rove.opportunities(source_valid,demo,status,category,deadline);
