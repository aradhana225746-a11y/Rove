import {leadPriority} from "./relevance.mjs";
import {canonical,queries} from "./ingest.mjs";
export function initDiscovery(db){
 db.exec(`CREATE TABLE IF NOT EXISTS pending_sources(host TEXT PRIMARY KEY, first_seen TEXT NOT NULL,last_seen TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS discovery_queue(url TEXT PRIMARY KEY,host TEXT NOT NULL,first_seen TEXT NOT NULL,last_seen TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS search_attempts(day TEXT NOT NULL,category TEXT NOT NULL,success INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,category));
 CREATE TABLE IF NOT EXISTS extraction_attempts(day TEXT NOT NULL,url TEXT NOT NULL,success INTEGER NOT NULL DEFAULT 0,tokens INTEGER,PRIMARY KEY(day,url));`);
 if(!db.prepare("PRAGMA table_info(search_attempts)").all().some(x=>x.name==="failure"))db.exec("ALTER TABLE search_attempts ADD COLUMN failure TEXT");
 if(!db.prepare("PRAGMA table_info(extraction_attempts)").all().some(x=>x.name==="credits"))db.exec("ALTER TABLE extraction_attempts ADD COLUMN credits INTEGER");
 const columns=db.prepare("PRAGMA table_info(discovery_queue)").all().map(x=>x.name);
 if(!columns.includes("next_attempt"))db.exec("ALTER TABLE discovery_queue ADD COLUMN next_attempt TEXT");
 if(!columns.includes("attempts"))db.exec("ALTER TABLE discovery_queue ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");
 if(!columns.includes("origin"))db.exec("ALTER TABLE discovery_queue ADD COLUMN origin TEXT");
 if(!columns.includes("priority")){
  db.exec("ALTER TABLE discovery_queue ADD COLUMN priority INTEGER NOT NULL DEFAULT 1");
  const update=db.prepare("UPDATE discovery_queue SET priority=? WHERE url=?");
  for(const row of db.prepare("SELECT url,origin FROM discovery_queue").all())update.run(leadPriority(row),row.url);
 }
 db.exec("CREATE INDEX IF NOT EXISTS queue_schedule ON discovery_queue(next_attempt,first_seen)");
}
export function enqueue(db,raw,origin,now,{title}={}){
 const url=canonical(raw);if(!url||url.length>2048)return false;
 const u=new URL(url);
 // Never retain private feed, account-management or token-bearing URLs.
 if(/^(?:www\.)?google\.(?:com|co\.in|co\.uk|com\.au|ca|de|fr|co\.jp)$/.test(u.hostname)&&/^\/(?:alerts|url|search|preferences|accounts)(?:\/|$)/.test(u.pathname)||[...u.searchParams.keys()].some(k=>/token|secret|password|auth|signature|api[_-]?key|session/i.test(k)))return false;
 const source=db.prepare("SELECT enabled FROM sources WHERE host=?").get(u.hostname);
 if(source&&source.enabled===0)return false;
 // A manually reviewed, discarded URL can be reconsidered after seven days.
 // A fresh curated lead is allowed through immediately for another review.
 const reviewed=db.prepare("SELECT checked_at FROM processed_urls WHERE url=? AND result='reviewed-skip'").get(url);
 if(reviewed&&origin!=="corners-lead"&&Date.parse(now)-Date.parse(reviewed.checked_at)<7*86400000)return false;
 const priority=leadPriority({url,title,origin});
 db.prepare("INSERT INTO discovery_queue(url,host,first_seen,last_seen,origin,priority) VALUES(?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET last_seen=excluded.last_seen,origin=CASE WHEN excluded.priority>discovery_queue.priority THEN excluded.origin ELSE discovery_queue.origin END,priority=max(discovery_queue.priority,excluded.priority)").run(url,u.hostname,now,now,origin,priority);
 if(!source)db.prepare("INSERT INTO pending_sources(host,first_seen,last_seen) VALUES(?,?,?) ON CONFLICT(host) DO UPDATE SET last_seen=excluded.last_seen").run(u.hostname,now,now);
 return true;
}
export function nextCandidates(db,now,limit=20){
 return db.prepare("SELECT q.url,q.attempts FROM discovery_queue q JOIN sources s ON q.host=s.host WHERE s.enabled=1 AND q.priority>0 AND (q.next_attempt IS NULL OR q.next_attempt<=?) ORDER BY q.priority DESC,COALESCE(q.next_attempt,q.first_seen),q.url LIMIT ?").all(now,limit);
}
export function deferCandidate(db,url,now,attempts=1){
 const next=new Date(Date.parse(now)+Math.min(168,6*2**Math.min(5,attempts-1))*3600000).toISOString();
 db.prepare("UPDATE discovery_queue SET attempts=attempts+1,next_attempt=? WHERE url=?").run(next,url);
}
export function finishCandidate(db,url){db.prepare("DELETE FROM discovery_queue WHERE url=?").run(url);}
export function searchFailure(error){
 const message=String(error?.message||"");
 const http=message.match(/^Search HTTP ([1-5][0-9]{2})$/);
 if(http)return "http-"+http[1];
 if(error?.name==="TimeoutError"||error?.name==="AbortError")return "timeout";
 if(message==="Unexpected search response"||message==="Invalid search response")return "invalid-response";
 return "request-failed";
}
export async function runSearches(db,search,now,{limit=3}={}){
 const day=now.slice(0,10),start=(Math.floor(Date.parse(now)/86400000)*limit)%queries.length;
 const report={attempted:0,success:0,queued:0,errors:0,failures:{}};
 for(let i=0;i<limit;i++){
 const q=queries[(start+i)%queries.length];
 // Claim before making a paid request; a crash or failure must not repeat charges today.
 const claim=db.prepare("INSERT OR IGNORE INTO search_attempts(day,category) VALUES(?,?)").run(day,q.category);
 if(!claim.changes)continue;
 report.attempted++;
 try{const urls=await search(q.query);if(!Array.isArray(urls))throw Error("Invalid search response");
 db.exec("BEGIN IMMEDIATE");
 try{for(const url of urls)if(enqueue(db,url,"search",now))report.queued++;
 db.prepare("UPDATE search_attempts SET success=1 WHERE day=? AND category=?").run(day,q.category);db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}
 report.success++;
 }catch(error){const failure=searchFailure(error);report.errors++;report.failures[failure]=(report.failures[failure]||0)+1;db.prepare("UPDATE search_attempts SET failure=? WHERE day=? AND category=?").run(failure,day,q.category);}
 }
 return report;
}
export function reviewSource(db,host,organisation,approve){
 if(!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)||!organisation?.trim())throw Error("Use an exact DNS hostname and organisation name");
 db.exec("BEGIN IMMEDIATE");
 try{db.prepare("INSERT INTO sources(host,organisation,enabled) VALUES(?,?,?) ON CONFLICT(host) DO UPDATE SET organisation=excluded.organisation,enabled=excluded.enabled").run(host,organisation.trim(),approve?1:0);
 db.prepare("DELETE FROM pending_sources WHERE host=?").run(host);
 if(approve)db.prepare("UPDATE discovery_queue SET next_attempt=NULL,attempts=0 WHERE host=?").run(host);
 else {db.prepare("DELETE FROM discovery_queue WHERE host=?").run(host);db.prepare("UPDATE opportunities SET source_valid=0 WHERE source_url LIKE ? OR source_url=?").run("https://"+host+"/%","https://"+host);}
 db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}
}


export function claimExtraction(db,url,now,limit=10){
 const day=now.slice(0,10);
 if(db.prepare("SELECT count(*) n FROM extraction_attempts WHERE day=?").get(day).n>=limit)return false;
 return Boolean(db.prepare("INSERT OR IGNORE INTO extraction_attempts(day,url) VALUES(?,?)").run(day,url).changes);
}
export function recordExtraction(db,url,now,usage){
 db.prepare("UPDATE extraction_attempts SET success=1,tokens=?,credits=? WHERE day=? AND url=?").run(Number.isInteger(usage?.total_tokens)?usage.total_tokens:null,Number.isInteger(usage?.credits)?usage.credits:null,now.slice(0,10),url);
}
