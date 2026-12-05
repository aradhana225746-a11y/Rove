import {load} from "cheerio";
import {canonical,readPage} from "./ingest.mjs";
import {enqueue} from "./discovery.mjs";
import {travelSources} from "./travel-grants.mjs";

export const ieeeDirectory="https://students.ieee.org/student-opportunities/";
export const ieeeTravelFeed="https://students.ieee.org/category/grant/travel-grant/feed/";
const officialHost="students.ieee.org";
const direct=new Set(travelSources.map(x=>x.url));
const grantPattern=/\b(?:travel|scholarship|fellowship|grant|competition|contest|award)\b/i;
// Only direct official links, never directory/sample records as publishable opportunities.
function candidate(raw,title){
 const url=canonical(raw);if(!url||direct.has(url))return null;
 const u=new URL(url);
 if(url===ieeeDirectory||url===ieeeTravelFeed||u.pathname==="/"||u.searchParams.size>3||/\.(?:pdf|png|jpg|zip)$/i.test(u.pathname)||/\/(?:feed|category|tag|wp-content|author|membership-benefits|submit-student-opportunity)(?:\/|$)/i.test(u.pathname))return null;
 if(u.hostname==="students.ieee.org"&&/\/(?:wie-travel-grant-program|student-opportunities\/sac-awards-programs|student-opportunities\/contests-for-students)\/?$/.test(u.pathname))return null;
 return {url,title:String(title||"").slice(0,240)};
}
export function directoryLeads(html){
 const $=load(html);
 return $(".search-result .Plinks a[href]").map((_,e)=>{
  const title=$(e).text().trim();const href=$(e).attr("href");
  if(!grantPattern.test(title))return null;
  try{const u=new URL(href,ieeeDirectory);return u.hostname===officialHost?candidate(u.href,title):null;}catch{return null;}
 }).get();
}
export function travelFeedLeads(xml){
 const $=load(xml,{xmlMode:true});if(!$("rss > channel").length)throw Error("Expected IEEE RSS");
 return $("rss > channel > item").map((_,e)=>{
  const u=$(e).find("link").first().text().trim();
  try{return new URL(u).hostname===officialHost?candidate(u,$(e).find("title").first().text()):null;}catch{return null;}
 }).get();
}
// Only retain public programme links; never store or log the Explorer's contributor details.
export function benefitsLeads(rows){
 if(!Array.isArray(rows)||rows.length>2000)throw Error("Unexpected IEEE benefit response");
 return rows.filter(r=>r?.verified===true&&r?.status==="Active"&&["Travel Grants","Funding","Fellowships","Competitions","Awards"].includes(r.category))
  .sort((a,b)=>(b.category==="Travel Grants")-(a.category==="Travel Grants"))
  .map(r=>candidate(r.url,r.title)).filter(Boolean);
}
const benefitsAPI="https://script.google.com/macros/s/AKfycbyRXF8cj1jQnMdl-dubUfwST4RRw87WpX_89LvvmSmAnZjGmj8Q3YrMQVZSUBX3MlNQ4w/exec";
async function fetchBenefits(){
 // Fixed, public browser endpoint. No account, cookies or writes.
 let url=benefitsAPI+"?verified=true";
 for(let hop=0;hop<3;hop++){
  const u=new URL(url);
  if(u.protocol!=="https:"||!["script.google.com","script.googleusercontent.com"].includes(u.hostname)||u.username||u.password||u.port)throw Error("Unexpected benefits API redirect");
  const r=await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(15000),headers:{"Accept":"application/json","User-Agent":"Rove/0.1 (public academic opportunity index)"}});
  if(r.status>=300&&r.status<400){const loc=r.headers.get("location");await r.body?.cancel();if(!loc)throw Error("Missing benefits redirect");url=new URL(loc,url).href;continue;}
  if(!r.ok||!r.body)throw Error("Benefits API HTTP "+r.status);
  const reader=r.body.getReader(),chunks=[];let bytes=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2000000){await reader.cancel();throw Error("Benefits response too large");}chunks.push(value);}}finally{reader.releaseLock();}
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
 }
 throw Error("Too many benefits redirects");
}
export async function ingestIEEE(db,now,{fetchPage=readPage,fetchExplorer=fetchBenefits}={}){
 const report={directory:0,travelFeed:0,benefits:0,queued:0,errors:0};
 const due=(key,hours)=>{const p=db.prepare("SELECT checked_at FROM processed_urls WHERE url=? AND result='lead-processed'").get(key);return !p||Date.parse(now)-Date.parse(p.checked_at)>=hours*3600000;};
 const done=key=>db.prepare("INSERT INTO processed_urls(url,checked_at,result) VALUES(?,?,'lead-processed') ON CONFLICT(url) DO UPDATE SET checked_at=excluded.checked_at,result=excluded.result").run(key,now);
 const add=(leads,limit)=>{
  let n=0;
  for(const {url,title} of leads){
   if(n>=limit)break;
   if(db.prepare("SELECT 1 FROM discovery_queue WHERE url=?").get(url))continue;
   if(db.prepare("SELECT 1 FROM opportunities WHERE source_url=? AND demo=0").get(url))continue;
   const prev=db.prepare("SELECT checked_at FROM processed_urls WHERE url=?").get(url);
   if(prev&&Date.parse(now)-Date.parse(prev.checked_at)<7*86400000)continue;
   if(enqueue(db,url,"ieee-official-lead",now,{title})){n++;report.queued++;}
  }
 };
 for(const [key,stat,parse,hours,limit] of [[ieeeTravelFeed,"travelFeed",travelFeedLeads,24,10],[ieeeDirectory,"directory",directoryLeads,24,10]]){
  if(!due(key,hours))continue;
  try{const p=await fetchPage(key,[officialHost]);const leads=parse(p.html);if(!leads.length)throw Error("Empty IEEE source");report[stat]=leads.length;add(leads,limit);done(key);}catch{report.errors++;}
 }
 const explorerKey="https://benefits.students.ieee.org/";
 if(due(explorerKey,24)){
  try{const leads=benefitsLeads(await fetchExplorer());if(!leads.length)throw Error("Empty verified benefits");report.benefits=leads.length;add(leads,15);done(explorerKey);}catch{report.errors++;}
 }
 return report;
}
