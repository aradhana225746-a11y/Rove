import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { cleanProfile } from "./profile.mjs";

export function openDb(path=process.env.RADAR_DB || "./data/radar.sqlite") {
  if(path!==":memory:") mkdirSync(dirname(resolve(path)),{recursive:true});
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS sources (
      host TEXT PRIMARY KEY, organisation TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS opportunities (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, organisation TEXT NOT NULL, category TEXT NOT NULL,
      cycle TEXT NOT NULL, country TEXT, remote INTEGER, funding TEXT, deadline TEXT, apply_url TEXT,
      source_url TEXT NOT NULL, last_checked TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('open','upcoming','closed','unknown')),
      source_valid INTEGER NOT NULL DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0,
      nationalities TEXT, residences TEXT, levels TEXT, years TEXT, fields TEXT, graduation_years TEXT,
      eligibility TEXT, summary TEXT
    );
    CREATE INDEX IF NOT EXISTS opportunity_feed ON opportunities(source_valid,demo,status,category,deadline);
    CREATE TABLE IF NOT EXISTS processed_urls (url TEXT PRIMARY KEY, content_hash TEXT, checked_at TEXT NOT NULL, result TEXT);
  `);
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="deadline_label"))db.exec("ALTER TABLE opportunities ADD COLUMN deadline_label TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="deadline_date"))db.exec("ALTER TABLE opportunities ADD COLUMN deadline_date TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="board_key"))db.exec("ALTER TABLE opportunities ADD COLUMN board_key TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="location_label"))db.exec("ALTER TABLE opportunities ADD COLUMN location_label TEXT");
  return db;
}
export function feed(db, input, {demo=false,limit=24,offset=0,all=false,now=new Date().toISOString()}={}) {
  const p=cleanProfile(input);
  const where=["source_valid=1","demo=?","status IN ('open','upcoming','unknown')","(deadline IS NULL OR deadline>=?)","(deadline_date IS NULL OR deadline_date>=date(?,'-1 day'))"];
  const args=[demo?1:0,now,now];
  // A null eligibility constraint means unknown, not universal eligibility.
  const match=(column, value)=>{if(value){where.push(`(${column} IS NULL OR EXISTS (SELECT 1 FROM json_each(${column}) WHERE value=?))`);args.push(value);}};
  if(!all){
    if(p.interests.length){where.push("category IN ("+p.interests.map(()=>"?").join(",")+")");args.push(...p.interests);}
    match("nationalities",p.nationality);match("residences",p.residence);match("levels",p.level);match("years",p.year);match("fields",p.field);match("graduation_years",p.graduation);
    if(p.funding!=="Any"){where.push("(funding IS NULL OR funding=?)");args.push(p.funding);}
    if(p.location==="Remote")where.push("(remote IS NULL OR remote=1)");
    if(p.residence && ["Domestic","International"].includes(p.location)){
      where.push(p.location==="Domestic"?"(country IS NULL OR country=?)":"(country IS NULL OR country<>?)");args.push(p.residence);
    }
  }
  const capped=Math.min(50,Math.max(1,Number.isInteger(limit)?limit:24));
  const start=Math.min(100000,Math.max(0,Number.isInteger(offset)?offset:0));
  const rows=db.prepare("SELECT id,title,organisation,category,cycle,country,location_label,remote,funding,deadline,deadline_label,deadline_date,apply_url,source_url,last_checked,CASE WHEN demo=0 AND status='open' AND julianday(last_checked)<julianday(?) - 2 THEN 'unknown' ELSE status END AS status,eligibility,summary FROM opportunities WHERE "+where.join(" AND ")+" ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END, COALESCE(deadline,deadline_date) IS NULL, COALESCE(deadline,deadline_date), id LIMIT ? OFFSET ?").all(now,...args,capped+1,start);
  return {items:rows.slice(0,capped),hasMore:rows.length>capped};
}

