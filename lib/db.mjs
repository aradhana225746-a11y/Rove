import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { cleanProfile, disciplineHints } from "./profile.mjs";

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
  db.function("radar_topic_match",{deterministic:true},(title,field)=>{const hints=disciplineHints(title);return hints.includes(field)?1:hints.length?-1:0;});
  return db;
}
export function feed(db, input, {demo=false,limit=24,offset=0,all=false,now=new Date().toISOString()}={}) {
  const p=cleanProfile(input);
  const where=["source_valid=1","demo=?","status IN ('open','upcoming','unknown')","(deadline IS NULL OR deadline>=?)","(deadline_date IS NULL OR deadline_date>=date(?,'-1 day'))"];
  const args=[demo?1:0,now,now];
  // Only explicit contradictions exclude records. A title clue is not a requirement.
  const ranking=[],rankArgs=[],matched=[],matchArgs=[],unknown=[],unknownArgs=[];
  const match=(column,value,weight=2)=>{
    if(!value)return;
    const expr=`EXISTS (SELECT 1 FROM json_each(${column}) WHERE value=?)`;
    where.push(`(${column} IS NULL OR ${expr})`);args.push(value);
    ranking.push(`CASE WHEN ${expr} THEN ${weight} ELSE 0 END`);rankArgs.push(value);
    matched.push(`CASE WHEN ${expr} THEN 1 ELSE 0 END`);matchArgs.push(value);
    unknown.push(`CASE WHEN ${column} IS NULL THEN 1 ELSE 0 END`);
  };
  if(!all){
    if(p.interests.length){where.push("category IN ("+p.interests.map(()=>"?").join(",")+")");args.push(...p.interests);}
    match("nationalities",p.nationality);match("residences",p.residence);match("levels",p.level,4);match("years",p.year,3);match("fields",p.field,12);match("graduation_years",p.graduation,3);
    if(p.field){ranking.push("CASE WHEN fields IS NULL THEN 10*radar_topic_match(title,?) ELSE 0 END");rankArgs.push(p.field);}
    if(p.funding!=="Any"){
      where.push("(funding IS NULL OR funding=?)");args.push(p.funding);
      ranking.push("CASE WHEN funding=? THEN 2 ELSE 0 END");rankArgs.push(p.funding);
    }
    if(p.location==="Remote"){where.push("(remote IS NULL OR remote=1)");ranking.push("CASE WHEN remote=1 THEN 2 ELSE 0 END");}
    if(p.residence && ["Domestic","International"].includes(p.location)){
      const expr=p.location==="Domestic"?"country=?":"country<>?";
      where.push("(country IS NULL OR "+expr+")");args.push(p.residence);
      ranking.push("CASE WHEN "+expr+" THEN 2 ELSE 0 END");rankArgs.push(p.residence);
    }
  }
  const capped=Math.min(50,Math.max(1,Number.isInteger(limit)?limit:24));
  const start=Math.min(100000,Math.max(0,Number.isInteger(offset)?offset:0));
  const sum=terms=>terms.length?terms.join("+"):"0";
  const rows=db.prepare(`WITH ranked AS (SELECT id,title,organisation,category,cycle,country,location_label,remote,funding,deadline,deadline_label,deadline_date,apply_url,source_url,last_checked,CASE WHEN demo=0 AND status='open' AND julianday(last_checked)<julianday(?) - 2 THEN 'unknown' ELSE status END AS status,eligibility,summary,(${sum(ranking)}) AS relevance,(${sum(matched)}) AS matched_criteria,(${sum(unknown)}) AS unknown_criteria FROM opportunities WHERE ${where.join(" AND ")}) SELECT * FROM ranked ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,relevance DESC,COALESCE(deadline,deadline_date) IS NULL,COALESCE(deadline,deadline_date),id LIMIT ? OFFSET ?`).all(now,...rankArgs,...matchArgs,...unknownArgs,...args,capped+1,start);
  return {items:rows.slice(0,capped),hasMore:rows.length>capped};
}
