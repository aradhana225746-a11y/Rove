import {load} from "cheerio";
import {readPublicPage} from "./public-page.mjs";
import {canonical} from "./ingest.mjs";
import {enqueue,reviewSource,finishCandidate} from "./discovery.mjs";

const normalize=s=>String(s??"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const hostOf=u=>{try{return new URL(u).hostname.toLowerCase();}catch{return "";}};
const under=(host,domain)=>host===domain||host.endsWith("."+domain);
const dnsName=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const academic=/\b(?:scholarships?|internships?|fellowships?|students?|undergraduates?|postgraduates?|research|universit(?:y|ies)|hackathons?|grants?|winter school|summer school|competitions?|bursaries|traineeships?|training|exchange|summit|mentorship|application)\b/i;
// Narrow topic negatives; never reject a whole domain because of one unrelated article.
export function irrelevantLead(url){
 let path="";try{path=normalize(decodeURIComponent(new URL(url).pathname));}catch{}
 return /\b(?:christmas tree collections?|hurricane [a-z]+ home damage|fema assessment|elections commission|coalition talks|surf advisory|surf warning|rip current warning|crypto airdrop|casino bonus)\b/.test(path);
}
export function inspectIdentity(html){
 const $=load(html);
 const branding=[
 $("title").first().text(),$('meta[property="og:site_name"]').attr("content"),$('meta[name="application-name"]').attr("content"),
 ...$("header img,header svg title,[class*='logo' i] img,img[class*='logo' i],img[id*='logo' i],a[class*='logo' i]").slice(0,30).map((_,e)=>[$(e).attr("alt"),$(e).attr("title"),$(e).attr("aria-label"),$(e).text()].filter(Boolean).join(" ")).get(),
 $("header").first().text().slice(0,2500),$("footer").first().text().slice(0,2000)
 ].filter(Boolean).map(normalize);
 const $main=$("main,article").first();
 const content=normalize(($main.length?$main.text():$("body").text()).slice(0,30000));
 const title=normalize($("h1").first().text()+" "+$("title").first().text());
 return {branding,content,title,opportunity:academic.test(title)||academic.test(content)};
}
export function registryMatch(records,host){
 const matches=[];
 for(const r of records||[]){
  if(r.status!=="active"||!/^https:\/\/ror\.org\/[a-z0-9]{9}$/.test(r.id||"")||!Array.isArray(r.domains)||!Array.isArray(r.names))continue;
  const sites=(r.links||[]).filter(x=>x.type==="website").map(x=>hostOf(x.value)).filter(Boolean);
  for(const d of r.domains){
   const domain=String(d).toLowerCase();
   if(!dnsName.test(domain)||!under(host,domain)||!sites.some(s=>under(s,domain)))continue;
   const name=r.names.find(n=>n.types?.includes("ror_display"))?.value;
   if(!name)continue;
   matches.push({id:r.id,domain,name,names:r.names.map(n=>n.value).filter(x=>typeof x==="string"),sites:sites.filter(s=>under(s,domain))});
  }
 }
 matches.sort((a,b)=>b.domain.length-a.domain.length);
 if(!matches.length)return null;
 const best=matches[0];
 return matches.some(x=>x.domain===best.domain&&x.id!==best.id)?null:best;
}
export function brandingMatches(identity,record){
 const names=record.names.map(normalize).filter(n=>n.length>=3);
 return names.some(n=>identity.branding.some(b=>(" "+b+" ").includes(" "+n+" ")));
}
async function lookupRegistry(host){
 const labels=host.split("."),all=[];
 // Search exact host and its parent domains, not arbitrary lookalike strings.
 for(let i=0;i<Math.min(labels.length-1,4);i++){
  const domain=labels.slice(i).join(".");
  const u=new URL("https://api.ror.org/v2/organizations");u.searchParams.set("query.advanced",'domains:"'+domain+'"');
  const response=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"}});
  if(!response.ok)throw Error("Registry HTTP "+response.status);
  const data=await response.json();if(!Array.isArray(data.items))throw Error("Invalid registry response");
  all.push(...data.items);
  const found=registryMatch(data.items,host);if(found&&found.domain===domain)return found;
 }
 return registryMatch(all,host);
}
function officialLinks(page){
 const $=load(page.html);const body=$("main,article").first();if(!body.length)return [];
 return [...new Set(body.find("a[href]").map((_,e)=>{
  const a=$(e);if(!/\b(?:official (?:website|source|application)|apply(?: now| here)?|application (?:portal|website|link))\b/i.test(a.text()))return null;
  try{const url=canonical(new URL(a.attr("href"),page.url).href);if(!url)return null;const u=new URL(url);if(u.hostname===hostOf(page.url)||!dnsName.test(u.hostname)||[...u.searchParams.keys()].some(k=>/token|secret|password|auth|signature|api[_-]?key|session/i.test(k)))return null;return url;}catch{return null;}
 }).get().filter(Boolean))].slice(0,3);
}
export function initSourceReviews(db){
 db.exec("CREATE TABLE IF NOT EXISTS source_reviews(host TEXT PRIMARY KEY,decision TEXT NOT NULL,reason TEXT NOT NULL,registry_id TEXT,checked_at TEXT NOT NULL,next_check TEXT NOT NULL)");
}
function audit(db,host,decision,reason,now,id=null,days=7){
 db.prepare("INSERT INTO source_reviews(host,decision,reason,registry_id,checked_at,next_check) VALUES(?,?,?,?,?,?) ON CONFLICT(host) DO UPDATE SET decision=excluded.decision,reason=excluded.reason,registry_id=excluded.registry_id,checked_at=excluded.checked_at,next_check=excluded.next_check").run(host,decision,reason,id,now,new Date(Date.parse(now)+days*86400000).toISOString());
}
export async function verifyPendingSources(db,now,{lookup=lookupRegistry,read=readPublicPage,limit=8}={}){
 initSourceReviews(db);
 const report={reviewed:0,approved:0,held:0,discarded:0,officialLeads:0,errors:0,decisions:[]};
 // Triage known clearly irrelevant URLs before any network work.
 for(const r of db.prepare("SELECT q.url FROM discovery_queue q JOIN pending_sources p ON p.host=q.host").all()){
  if(!irrelevantLead(r.url))continue;
  db.prepare("INSERT INTO processed_urls(url,checked_at,result) VALUES(?,?,'reviewed-skip') ON CONFLICT(url) DO UPDATE SET checked_at=excluded.checked_at,result='reviewed-skip'").run(r.url,now);
  finishCandidate(db,r.url);report.discarded++;
 }
 db.exec("DELETE FROM pending_sources WHERE NOT EXISTS(SELECT 1 FROM discovery_queue q WHERE q.host=pending_sources.host)");
 const candidates=db.prepare("SELECT p.host FROM pending_sources p LEFT JOIN source_reviews r ON r.host=p.host WHERE r.next_check IS NULL OR r.next_check<=? ORDER BY (SELECT max(priority) FROM discovery_queue q WHERE q.host=p.host) DESC,p.first_seen LIMIT ?").all(now,Math.min(12,Math.max(1,limit)));
 for(const {host} of candidates){
  report.reviewed++;
  const lead=db.prepare("SELECT url FROM discovery_queue WHERE host=? ORDER BY priority DESC,first_seen LIMIT 1").get(host);
  if(!lead||!dnsName.test(host)){report.held++;continue;}
  try{
   const record=await lookup(host);
   if(!record){
    // Unknown publisher is lead-only. Never grant it publication access based on its own branding.
    let leads=0;try{const page=await read(lead.url,[host]);for(const url of officialLinks(page))if(enqueue(db,url,"official-link",now))leads++;}catch{}
    report.officialLeads+=leads;report.held++;
    const reason=leads?"Independent registry match absent; official links queued":"No independently registered domain match";
    audit(db,host,"held",reason,now);report.decisions.push({host,decision:"held",reason});continue;
   }
   const allowed=[...new Set([host,record.domain,...record.sites])].filter(h=>under(h,record.domain));
   // Prefer the actual opportunity page, fall back to the same site's homepage for branding.
   let page,identity;
   try{page=await read(lead.url,allowed);identity=inspectIdentity(page.html);}catch{}
   if(!identity||!brandingMatches(identity,record)){
    page=await read("https://"+host+"/",allowed);identity=inspectIdentity(page.html);
   }
   if(!brandingMatches(identity,record)){
    const reason="Registered domain found but page branding did not match";
    audit(db,host,"held",reason,now,record.id);report.held++;report.decisions.push({host,decision:"held",reason});continue;
   }
   // Only the exact discovered host and a verified same-registry redirect target are approved.
   const finalHost=hostOf(page.url);
   if(!allowed.includes(finalHost))throw Error("Unexpected verified page host");
   for(const h of new Set([host,finalHost])){
    const existing=db.prepare("SELECT enabled FROM sources WHERE host=?").get(h);
    if(existing)continue; // never override manual rejection or ownership
    reviewSource(db,h,record.name,true);
    audit(db,h,"approved","Active registry domain + matching website branding",now,record.id);
   }
   report.approved++;report.decisions.push({host,decision:"approved",organisation:record.name,registry:record.id});
  }catch(e){
   report.held++;report.errors++;
   const reason=String(e.message||"Verification failed").slice(0,150);
   audit(db,host,"held",reason,now,null,1);report.decisions.push({host,decision:"held",reason});
  }
 }
 return report;
}
