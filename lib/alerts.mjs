import {leadPriority} from "./relevance.mjs";
import {load} from "cheerio";
import {canonical} from "./ingest.mjs";
import {enqueue} from "./discovery.mjs";
export function validAlertFeed(value){
 try{
 const u=new URL(value);
 return u.protocol==="https:"&&u.hostname==="www.google.com"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^\/alerts\/feeds\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/?$/.test(u.pathname);
 }catch{return false;}
}
export function parseAlertFeed(xml){
 const $=load(xml,{xmlMode:true});
 if(!$("feed").length&&!$("rss > channel").length)throw Error("Expected an Atom or RSS feed");
 const seen=new Set();
 const result=[];
 $("feed > entry,rss > channel > item").each((_,entry)=>{
  const e=$(entry);
  const title=load(e.children("title").first().text()).text().replace(/\s+/g," ").trim().slice(0,300);
  const link=e.children("link").filter((_,l)=>!$(l).attr("rel")||$(l).attr("rel")==="alternate").first();
  const url=canonical(link.attr("href")||link.text());
  if(!url||seen.has(url))return;
  const u=new URL(url);
  // Drop account, feed and tracking endpoints. Do not discard unknown publishers just because the keyword is broad.
  if(/^(?:www\.)?google\.(?:com|co\.in|co\.uk|com\.au|ca|de|fr|co\.jp)$/.test(u.hostname)&&/^\/(?:alerts|url|search|preferences|accounts)(?:\/|$)/.test(u.pathname))return;
  if([...u.searchParams.keys()].some(k=>/token|secret|password|auth|signature|session|api[_-]?key/i.test(k)))return;
  seen.add(url);result.push({url,title});
 });
 return result;
}
export async function fetchAlertFeed(url,{request=fetch}={}){
 if(!validAlertFeed(url))throw Error("Invalid Google Alerts RSS address");
 const response=await request(url,{redirect:"error",signal:AbortSignal.timeout(15000),headers:{Accept:"application/atom+xml,application/rss+xml,application/xml,text/xml","User-Agent":"OpportunityRadar/0.1"}});
 if(!response.ok)throw Error("Feed HTTP "+response.status);
 if(Number(response.headers.get("content-length"))>1000000)throw Error("Feed too large");
 const reader=response.body.getReader();let size=0;const chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1000000){await reader.cancel();throw Error("Feed too large");}chunks.push(value);}
 return parseAlertFeed(Buffer.concat(chunks).toString("utf8"));
}
export async function ingestAlerts(db,raw,now,{fetchFeed=fetchAlertFeed}={}){
 const feeds=[...new Set(String(raw||"").split(",").map(s=>s.trim()).filter(Boolean))].slice(0,25);
 const report={configured:feeds.length,feeds:0,links:0,queued:0,known:0,filtered:0,errors:0};
 for(const url of feeds){
 try{
 if(!validAlertFeed(url))throw Error("Invalid feed");
 const entries=await fetchFeed(url);
 db.exec("BEGIN IMMEDIATE");
 try{
 for(const entry of entries){
 report.links++;
 if(leadPriority({...entry,origin:"alert-feed"})===0){report.filtered++;continue;}
 const processed=db.prepare("SELECT checked_at FROM processed_urls WHERE url=? AND result='processed'").get(entry.url);
 // A repeating alert does not need a new fetch within seven days; active listings are rechecked by the regular monitor.
 if(processed&&Date.parse(now)-Date.parse(processed.checked_at)<7*86400000){report.known++;continue;}
 if(enqueue(db,entry.url,"alert-feed",now,{title:entry.title}))report.queued++;
 }
 db.exec("COMMIT");report.feeds++;
 }catch(e){db.exec("ROLLBACK");throw e;}
 }catch{report.errors++;}
 }
 return report;
}
