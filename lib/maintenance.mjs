import {validSource} from "./source.mjs";
import {finishCandidate} from "./discovery.mjs";
import {boards,boardUrl} from "./boards.mjs";
import {feed} from "./db.mjs";

// Only retire clearly irrelevant URLs, test fixtures and redundant third-party reposts.
// Never infer source ownership from a suffix or a keyword.
export function tidyQueue(db,now){
 const rows=db.prepare("SELECT url,host,priority,origin FROM discovery_queue").all();
 let retired=0;
 db.exec("BEGIN IMMEDIATE");
 try{
 for(const row of rows){
 const social=/^(?:www\.)?(?:facebook\.com|linkedin\.com|instagram\.com|youtube\.com|twitter\.com|x\.com)$/.test(row.host);
 if(row.priority!==0&&row.origin!=="integration-test"&&!social)continue;
 db.prepare("INSERT INTO processed_urls(url,checked_at,result) VALUES(?,?,'reviewed-skip') ON CONFLICT(url) DO UPDATE SET checked_at=excluded.checked_at,result=excluded.result WHERE processed_urls.result NOT IN ('processed','lead-processed') OR processed_urls.result IS NULL").run(row.url,now);
 finishCandidate(db,row.url);retired++;
 }
 db.exec("DELETE FROM pending_sources WHERE NOT EXISTS (SELECT 1 FROM discovery_queue q WHERE q.host=pending_sources.host)");
 db.exec("COMMIT");
 }catch(e){db.exec("ROLLBACK");throw e;}
 return retired;
}
export function expireRecords(db,now){
 return db.prepare("UPDATE opportunities SET status='closed' WHERE demo=0 AND status!='closed' AND ((deadline IS NOT NULL AND deadline<?) OR (deadline_date IS NOT NULL AND deadline_date<date(?,'+330 minutes')))").run(now,now).changes;
}
export function dataHealth(db,now){
 const integrity=db.prepare("PRAGMA quick_check").all().every(r=>Object.values(r)[0]==="ok");
 const hosts=db.prepare("SELECT host FROM sources WHERE enabled=1").all().map(r=>r.host);
 let invalid=0;
 for(const r of db.prepare("SELECT source_url,board_key FROM opportunities WHERE demo=0 AND source_valid=1").all()){
  if(r.board_key){
   const board=boards.find(b=>b.key===r.board_key);
   const id=Number(r.source_url.split("/").pop());
   if(!board||!boardUrl(board,{id,absolute_url:r.source_url}))invalid++;
  }else if(!validSource(r.source_url,hosts))invalid++;
 }
 const expired=db.prepare("SELECT count(*) n FROM opportunities WHERE demo=0 AND source_valid=1 AND status!='closed' AND ((deadline IS NOT NULL AND deadline<?) OR (deadline_date IS NOT NULL AND deadline_date<date(?,'+330 minutes')))").get(now,now).n;
 const duplicates=db.prepare("SELECT count(*) n FROM (SELECT organisation,title,cycle,coalesce(country,'') FROM opportunities WHERE demo=0 AND source_valid=1 AND status!='closed' GROUP BY organisation,title,cycle,coalesce(country,'') HAVING count(*)>1)").get().n;
 const stale=db.prepare("SELECT count(*) n FROM opportunities WHERE demo=0 AND source_valid=1 AND status IN ('open','upcoming') AND julianday(last_checked)<julianday(?) - 2").get(now).n;
 const sample=feed(db,{}, {all:true,now});
 return {integrity,invalid,expired,duplicates,stale,feedReadable:Array.isArray(sample.items),ok:integrity&&invalid===0&&expired===0&&duplicates===0};
}
