import {eligibilityBreakdown} from "./application.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { cleanProfile, disciplineHints, categories } from "./profile.mjs";

export function openDb(path=process.env.RADAR_DB || "./data/radar.sqlite") {
  if(path!==":memory:") mkdirSync(dirname(resolve(/*turbopackIgnore: true*/ path)),{recursive:true});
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
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="deadline_evidence"))db.exec("ALTER TABLE opportunities ADD COLUMN deadline_evidence TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="deadline_label"))db.exec("ALTER TABLE opportunities ADD COLUMN deadline_label TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="deadline_date"))db.exec("ALTER TABLE opportunities ADD COLUMN deadline_date TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="board_key"))db.exec("ALTER TABLE opportunities ADD COLUMN board_key TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="location_label"))db.exec("ALTER TABLE opportunities ADD COLUMN location_label TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="first_seen"))db.exec("ALTER TABLE opportunities ADD COLUMN first_seen TEXT");
  if(!db.prepare("PRAGMA table_info(opportunities)").all().some(c=>c.name==="announced_date"))db.exec("ALTER TABLE opportunities ADD COLUMN announced_date TEXT");
  db.exec(`CREATE TRIGGER IF NOT EXISTS opportunity_first_seen AFTER INSERT ON opportunities WHEN NEW.first_seen IS NULL BEGIN UPDATE opportunities SET first_seen=NEW.last_checked WHERE id=NEW.id; END;
  CREATE INDEX IF NOT EXISTS opportunity_recent ON opportunities(source_valid,demo,first_seen);`);
  db.exec(`CREATE TABLE IF NOT EXISTS source_snapshots(hash TEXT PRIMARY KEY,url TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS document_chunks(id TEXT PRIMARY KEY,opportunity_id TEXT NOT NULL,snapshot TEXT NOT NULL,passage TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS chunk_listing ON document_chunks(opportunity_id);
    CREATE TABLE IF NOT EXISTS crawl_runs(started_at TEXT PRIMARY KEY,finished_at TEXT,report TEXT);
    CREATE TABLE IF NOT EXISTS opportunity_history(id TEXT PRIMARY KEY,opportunity_id TEXT,changed_at TEXT,status TEXT,deadline TEXT);
    CREATE TRIGGER IF NOT EXISTS record_change AFTER UPDATE ON opportunities
    WHEN NEW.status IS NOT OLD.status OR NEW.deadline IS NOT OLD.deadline OR NEW.deadline_date IS NOT OLD.deadline_date
    BEGIN INSERT INTO opportunity_history VALUES(lower(hex(randomblob(16))),NEW.id,datetime('now'),NEW.status,coalesce(NEW.deadline,NEW.deadline_date)); END;`);
  db.function("radar_topic_match",{deterministic:true},(title,field)=>{const hints=disciplineHints(title);return hints.includes(field)?1:hints.length?-1:0;});
  return db;
}
export function feed(db, input, {demo=false,limit=24,offset=0,all=false,view="for-you",query="",category="",saved=/** @type {string[]} */ ([]),now=new Date().toISOString()}={}) {
  const p=cleanProfile(input);
  view=["for-you","explore","closing","new","saved"].includes(view)?view:"for-you";
  all=all||view==="explore"||view==="saved";
  const where=["source_valid=1","demo=?"],args=[demo?1:0];
  if(view==="saved"){
    const ids=Array.isArray(saved)?[...new Set(saved.filter(x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)))].slice(0,200):[];
    if(!ids.length)return {items:[],hasMore:false};
    where.push("id IN ("+ids.map(()=>"?").join(",")+")");args.push(...ids);
  }else{
    where.push("status IN ('open','upcoming','unknown')","(deadline IS NULL OR deadline>=?)","(deadline_date IS NULL OR deadline_date>=date(?,'+330 minutes'))");args.push(now,now);
  }
  if(view==="closing"){
    where.push("status='open'","(demo=1 OR julianday(last_checked)>=julianday(?) - 2)","((deadline IS NOT NULL AND julianday(deadline)<=julianday(?) + 7) OR (deadline IS NULL AND deadline_date IS NOT NULL AND deadline_date<=date(?,'+330 minutes','+7 day')))");args.push(now,now,now);
  }
  if(view==="new"){where.push("first_seen IS NOT NULL","julianday(first_seen)>=julianday(?) - 7");args.push(now);}
  if(categories.includes(category)){where.push("category=?");args.push(category);}
  const terms=typeof query==="string"?query.trim().toLowerCase().slice(0,120).split(/\s+/).filter(Boolean).slice(0,8):[];
  for(const term of terms){where.push("instr(lower(title||' '||organisation||' '||category||' '||coalesce(summary,'')||' '||coalesce(location_label,'')),?)>0");args.push(term);}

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
  const order=view==="new"?"first_seen DESC,relevance DESC,id":view==="closing"?"COALESCE(deadline,deadline_date),relevance DESC,id":"CASE status WHEN 'open' THEN 0 WHEN 'upcoming' THEN 1 WHEN 'unknown' THEN 2 ELSE 3 END,relevance DESC,COALESCE(deadline,deadline_date) IS NULL,COALESCE(deadline,deadline_date),id";
  const rows=db.prepare(`WITH ranked AS (SELECT id,title,organisation,category,cycle,country,location_label,remote,funding,deadline,deadline_evidence,deadline_label,deadline_date,apply_url,source_url,last_checked,first_seen,announced_date,nationalities,residences,levels,years,fields,graduation_years,CASE WHEN status='closed' OR (deadline IS NOT NULL AND deadline<?) OR (deadline_date IS NOT NULL AND deadline_date<date(?,'+330 minutes')) THEN 'closed' WHEN demo=0 AND status='open' AND julianday(last_checked)<julianday(?) - 2 THEN 'unknown' ELSE status END AS status,eligibility,summary,(${sum(ranking)}) AS relevance,(${sum(matched)}) AS matched_criteria,(${sum(unknown)}) AS unknown_criteria FROM opportunities WHERE ${where.join(" AND ")}) SELECT * FROM ranked ORDER BY ${order} LIMIT ? OFFSET ?`).all(now,now,now,...rankArgs,...matchArgs,...unknownArgs,...args,capped+1,start);
  return {items:rows.slice(0,capped).map(row=>{const eligibility_breakdown=eligibilityBreakdown(row,p);const {nationalities,residences,levels,years,fields,graduation_years,...publicRow}=row;return {...publicRow,eligibility_breakdown};}),hasMore:rows.length>capped};
}
