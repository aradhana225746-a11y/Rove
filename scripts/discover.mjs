import {boards,fetchBoard,syncBoard} from "../lib/boards.mjs";
import {readFileSync} from "node:fs";
import {openDb} from "../lib/db.mjs";
import {sources,trusted,canonical,feedLinks,readPage,parseKnown,saveOpportunity,queries,searchOlostep,extractAI,contentHash} from "../lib/ingest.mjs";
import {validSource} from "../lib/source.mjs";
const db=openDb(),now=new Date().toISOString();
const report={boards:0,boardPublished:0,boardClosed:0,checked:0,saved:0,unchanged:0,unapproved:0,errors:0,searches:0,feeds:0};
try{
 const seed=db.prepare("INSERT OR IGNORE INTO sources(host,organisation) VALUES(?,?)");for(const [host,org] of Object.entries(trusted))seed.run(host,org);
 db.exec("CREATE TABLE IF NOT EXISTS pending_sources(host TEXT PRIMARY KEY, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL); CREATE TABLE IF NOT EXISTS search_runs(day TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS discovery_queue(url TEXT PRIMARY KEY,host TEXT NOT NULL, first_seen TEXT NOT NULL,last_seen TEXT NOT NULL)");
 const hosts=db.prepare("SELECT host FROM sources WHERE enabled=1").all().map(r=>r.host);
 const candidates=new Map(sources.map(s=>[s.url,s]));
 try{for(const raw of JSON.parse(readFileSync("data/alert-links.json","utf8")).slice(0,300)){const url=canonical(raw);if(url&&!candidates.has(url))candidates.set(url,{url});}}catch(e){if(e.code!=="ENOENT"){report.errors++;console.warn("Invalid alert link import");}}
 for(const url of (process.env.RADAR_ALERT_FEEDS||"").split(",").map(s=>s.trim()).filter(Boolean).slice(0,25)){
 try{const u=new URL(url);if(u.hostname!=="www.google.com"||!u.pathname.startsWith("/alerts/feeds/"))throw Error("Invalid Google Alerts feed");const p=await readPage(u.href,["www.google.com"]);for(const link of feedLinks(p.html))if(!candidates.has(link))candidates.set(link,{url:link});report.feeds++;}catch{report.errors++;console.warn("Alert feed unavailable");}}
 if(process.env.OLOSTEP_API_KEY&&process.argv.includes("--search")&&!db.prepare("SELECT day FROM search_runs WHERE day=?").get(now.slice(0,10))){
 const start=(Math.floor(Date.now()/86400000)*3)%queries.length;for(let i=0;i<3;i++){const q=queries[(start+i)%queries.length];try{for(const url of await searchOlostep(q.query,process.env.OLOSTEP_API_KEY))if(!candidates.has(url))candidates.set(url,{url});report.searches++;}catch(e){report.errors++;console.warn("Discovery search failed:",e.message);}}if(report.searches===3)db.prepare("INSERT OR IGNORE INTO search_runs(day) VALUES(?)").run(now.slice(0,10));}
 for(const r of db.prepare("SELECT q.url FROM discovery_queue q JOIN sources s ON q.host=s.host WHERE s.enabled=1 ORDER BY q.first_seen LIMIT 20").all())if(!candidates.has(r.url))candidates.set(r.url,{url:r.url});
 // Retain known approved pages from prior runs so changes are revisited.
 for(const r of db.prepare("SELECT DISTINCT source_url FROM opportunities WHERE demo=0 AND board_key IS NULL AND status!='closed' LIMIT 50").all())if(!candidates.has(r.source_url))candidates.set(r.source_url,{url:r.source_url});
 for(const s of [...candidates.values()].slice(0,60)){
 const url=canonical(s.url);if(!url)continue;
 if(!validSource(url,hosts)){report.unapproved++;const host=new URL(url).hostname;db.prepare("INSERT INTO discovery_queue(url,host,first_seen,last_seen) VALUES(?,?,?,?) ON CONFLICT(url) DO UPDATE SET last_seen=excluded.last_seen").run(url,host,now,now);db.prepare("INSERT INTO pending_sources(host,first_seen,last_seen) VALUES(?,?,?) ON CONFLICT(host) DO UPDATE SET last_seen=excluded.last_seen").run(host,now,now);continue;}
 try{
 const page=await readPage(url,hosts);report.checked++;const digest=contentHash("parser-v3:"+page.html);
 const known=db.prepare("SELECT content_hash,result FROM processed_urls WHERE url=?").get(url);
 if(known?.content_hash===digest&&known.result==="processed"){report.unchanged++;db.prepare("UPDATE opportunities SET last_checked=? WHERE source_url=? AND demo=0").run(now,page.url);continue;}
 const kind=s.kind||sources.find(x=>canonical(x.url)===url)?.kind;
 let records=kind?parseKnown({...s,kind},page,now):[];
 if(!kind&&process.env.LLM_API_KEY&&process.env.LLM_BASE_URL&&process.env.LLM_MODEL)records=await extractAI(page,{url:process.env.LLM_BASE_URL,key:process.env.LLM_API_KEY,model:process.env.LLM_MODEL});
 if(!kind&&!(process.env.LLM_API_KEY&&process.env.LLM_BASE_URL&&process.env.LLM_MODEL))continue;
 if(!records.length&&kind){report.errors++;console.warn("Known page parser found no records:",new URL(url).hostname);continue;}
 for(const record of records)if(saveOpportunity(db,record,page.url,now))report.saved++;
 db.prepare("DELETE FROM discovery_queue WHERE url=?").run(url);
 db.prepare("INSERT INTO processed_urls(url,content_hash,checked_at,result) VALUES(?,?,?,'processed') ON CONFLICT(url) DO UPDATE SET content_hash=excluded.content_hash,checked_at=excluded.checked_at,result=excluded.result").run(url,digest,now);
 }catch(e){report.errors++;console.warn("Source check failed:",new URL(url).hostname,e.message);}
 }
 for(const board of boards){try{const result=syncBoard(db,board,await fetchBoard(board),now);report.boards++;report.boardPublished+=result.published;report.boardClosed+=result.closed;}catch(e){report.errors++;console.warn("Board check failed:",board.key,e.message);}}
 db.prepare("UPDATE opportunities SET status='closed' WHERE demo=0 AND deadline IS NOT NULL AND deadline<?").run(now);
 console.log(JSON.stringify(report));console.log("Live records:",db.prepare("SELECT status,count(*) AS count FROM opportunities WHERE demo=0 GROUP BY status").all());
}finally{db.close();}

