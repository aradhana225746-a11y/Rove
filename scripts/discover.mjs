import {updateIndex} from "../lib/rag.mjs";
import {database} from "../lib/cloud.mjs";
import {indexPage} from "../lib/documents.mjs";
import {invalidatePage,publishPage,reportsClosure} from "../lib/evidence.mjs";
import {ingestIEEE} from "../lib/ieee.mjs";
import {verifyPendingSources} from "../lib/source-review.mjs";
import {announcementDate} from "../lib/announcement.mjs";
import {tidyQueue,expireRecords,dataHealth} from "../lib/maintenance.mjs";
import {extractOlostep} from "../lib/olostep.mjs";
import {ingestCorners} from "../lib/corners.mjs";
import {ingestAlerts} from "../lib/alerts.mjs";
import {initDiscovery,enqueue,nextCandidates,deferCandidate,finishCandidate,runSearches,claimExtraction,recordExtraction} from "../lib/discovery.mjs";
import {pageInput} from "../lib/antigravity.mjs";
import {boards,fetchBoard,syncBoard} from "../lib/boards.mjs";
import {readFileSync} from "node:fs";
import {writer} from "../lib/cloud.mjs";
import {sources,trusted,canonical,feedLinks,readPage,parseKnown,saveOpportunity,queries,searchOlostep,extractAI,contentHash} from "../lib/ingest.mjs";
import {validSource} from "../lib/source.mjs";
let success=false;
const session=await writer(),{db}=session,now=new Date().toISOString();
const report={boards:0,boardPublished:0,boardClosed:0,checked:0,saved:0,unchanged:0,unapproved:0,errors:0,searches:0,feeds:0,extractions:0,extractionTokens:0};
try{
 const seed=db.prepare("INSERT OR IGNORE INTO sources(host,organisation) VALUES(?,?)");for(const [host,org] of Object.entries(trusted))seed.run(host,org);
 initDiscovery(db);
 report.startedAt=now;
 db.prepare("INSERT INTO crawl_runs(started_at) VALUES(?)").run(now);
 await session.checkpoint();
 const searched=new Set();report.searchPublished=0;
 const candidates=new Map(sources.map(s=>[s.url,s]));
 const provider=process.env.RADAR_EXTRACTION_PROVIDER||"olostep";
 const hasLLM=provider==="olostep"?Boolean(process.env.OLOSTEP_API_KEY):provider==="api"&&Boolean(process.env.LLM_API_KEY&&process.env.LLM_BASE_URL&&process.env.LLM_MODEL);
 report.extractionCredits=0;
 report.extractionEnabled=hasLLM;
 if(!["api","olostep"].includes(provider))console.warn("Unsupported scheduled extraction provider; use a supported model API.");
 try{for(const raw of JSON.parse(readFileSync("data/alert-links.json","utf8")).slice(0,300))enqueue(db,raw,"alert-import",now);}catch(e){if(e.code!=="ENOENT"){report.errors++;console.warn("Invalid alert link import");}}
 const alertReport=await ingestAlerts(db,process.env.RADAR_ALERT_FEEDS,now);
 report.feeds=alertReport.feeds;report.alertLinks=alertReport.links;report.alertQueued=alertReport.queued;report.alertFiltered=alertReport.filtered;report.alertErrors=alertReport.errors;report.errors+=alertReport.errors;
 if(process.env.OLOSTEP_API_KEY&&process.argv.includes("--search")){
 const result=await runSearches(db,async q=>{await session.checkpoint();const urls=await searchOlostep(q,process.env.OLOSTEP_API_KEY);for(const url of urls)searched.add(url);return urls;},now);
 report.searches=result.success;report.searchAttempts=result.attempted;report.searchFailures=result.failures;report.errors+=result.errors;
 }
 const corners=await ingestCorners(db,now);
 report.cornersArticles=corners.articles;report.cornersLinks=corners.links;report.cornersQueued=corners.queued;report.errors+=corners.errors;
 report.ieee=await ingestIEEE(db,now);
 report.errors+=report.ieee.errors;
 report.retiredLeads=tidyQueue(db,now);
 report.sourceReview=await verifyPendingSources(db,now);
 const hosts=db.prepare("SELECT host FROM sources WHERE enabled=1").all().map(r=>r.host);
 if(hasLLM)for(const r of nextCandidates(db,now,20))if(!candidates.has(r.url))candidates.set(r.url,{url:r.url,attempts:r.attempts});
 // Retain known approved pages from prior runs so changes are revisited.
 for(const r of db.prepare("SELECT source_url FROM opportunities WHERE demo=0 AND source_valid=1 AND board_key IS NULL AND status!='closed' GROUP BY source_url ORDER BY min(last_checked),source_url LIMIT 50").all())if(!candidates.has(r.source_url))candidates.set(r.source_url,{url:r.source_url});
 for(const s of [...candidates.values()].slice(0,60)){
 const url=canonical(s.url);if(!url)continue;
 if(!validSource(url,hosts)){report.unapproved++;continue;}
 let page;
 try{
 try{page=await readPage(url,hosts);}
 catch(error){invalidatePage(db,url,error.message==="HTTP 410");throw error;}
 report.checked++;
 if(url!==page.url)invalidatePage(db,url);
 const input=pageInput(page);
 if(reportsClosure(input.text)){invalidatePage(db,page.url);continue;}
 // Fill missing publication metadata without changing reviewed records or spending extraction credits.
 for(const r of db.prepare("SELECT id,title,cycle FROM opportunities WHERE source_url=? AND demo=0 AND announced_date IS NULL").all(page.url)){const d=announcementDate(page,r,now);if(d)db.prepare("UPDATE opportunities SET announced_date=? WHERE id=? AND announced_date IS NULL").run(d,r.id);}
 const kind=s.kind||sources.find(x=>canonical(x.url)===url)?.kind;
 const digest=contentHash(kind?"parser-v4:"+page.html:provider+"-v5:"+JSON.stringify(pageInput(page)));
 const known=db.prepare("SELECT content_hash,result FROM processed_urls WHERE url=?").get(url);
 if(!kind&&known?.content_hash===digest&&known.result==="processed"&&!db.prepare("SELECT 1 FROM opportunities WHERE source_url=? AND demo=0 AND status='upcoming' AND julianday(last_checked)<julianday(?) - 2").get(page.url,now)){report.unchanged++;db.prepare("UPDATE opportunities SET last_checked=? WHERE source_url=? AND demo=0 AND status IN ('open','closed')").run(now,page.url);finishCandidate(db,url);continue;}
 let records=kind?parseKnown({...s,kind},page,now):[];
 if(!kind){
 // Preserve manually reviewed snapshots; do not let a model overwrite their eligibility.
 const manuallyReviewed=!known&&db.prepare("SELECT 1 FROM opportunities WHERE source_url=? AND demo=0 AND board_key IS NULL").get(page.url);
 if(manuallyReviewed)continue;
 if(!hasLLM||!claimExtraction(db,url,now,provider==="olostep"?5:10)){invalidatePage(db,page.url);continue;}
 await session.checkpoint();
 if(provider==="olostep"){
 const result=await extractOlostep(page,{key:process.env.OLOSTEP_API_KEY,hosts,now});records=result.records;
 recordExtraction(db,url,now,{credits:result.credits});report.extractionCredits+=result.credits??20;
 }else{records=await extractAI(page,{url:process.env.LLM_BASE_URL,key:process.env.LLM_API_KEY,model:process.env.LLM_MODEL,now});recordExtraction(db,url,now);}
 // An empty extraction is not evidence that existing records remain current.
 if(!records.length&&db.prepare("SELECT 1 FROM opportunities WHERE source_url=? AND demo=0").get(page.url)){invalidatePage(db,page.url);report.extractions++;continue;}
 report.extractions++;
 }
 if(!records.length&&kind){invalidatePage(db,page.url);report.errors++;console.warn("Known page parser found no records:",new URL(url).hostname);continue;}
 publishPage(db,page.url,records,record=>saveOpportunity(db,{...record,announced_date:announcementDate(page,record,now)},page.url,now,{returnId:true}));report.saved+=records.length;
 indexPage(db,page.url,input.text,now);
 if(!kind&&searched.has(url))report.searchPublished+=records.length;
 finishCandidate(db,url);
 db.prepare("INSERT INTO processed_urls(url,content_hash,checked_at,result) VALUES(?,?,?,'processed') ON CONFLICT(url) DO UPDATE SET content_hash=excluded.content_hash,checked_at=excluded.checked_at,result=excluded.result").run(url,digest,now);
 }catch(e){if(page)invalidatePage(db,page.url);report.errors++;deferCandidate(db,url,now,(s.attempts||0)+1);console.warn("Source check failed:",new URL(url).hostname,e.message);}
 }
 for(const board of boards){try{const result=syncBoard(db,board,await fetchBoard(board),now);report.boards++;report.boardPublished+=result.published;report.boardClosed+=result.closed;}catch(e){report.errors++;console.warn("Board check failed:",board.key,e.message);}}
 report.expired=expireRecords(db,now);
 report.health=dataHealth(db,now);
 report.finishedAt=new Date().toISOString();
 db.prepare("UPDATE crawl_runs SET finished_at=?,report=? WHERE started_at=?").run(report.finishedAt,JSON.stringify(report),now);
 if(!report.health.ok)process.exitCode=1;
 report.pendingSources=db.prepare("SELECT count(*) n FROM pending_sources").get().n;report.queued=db.prepare("SELECT count(*) n FROM discovery_queue").get().n;console.log(JSON.stringify(report));console.log("Live records:",db.prepare("SELECT status,count(*) AS count FROM opportunities WHERE demo=0 GROUP BY status").all());
 success=true;
}finally{await session.finish(success);}


if(process.env.DATABASE_URL){
 try{console.log("Passages indexed:",await updateIndex());}
 catch{console.error("Embedding refresh failed");process.exitCode=1;}
 finally{await database().end();}
}
