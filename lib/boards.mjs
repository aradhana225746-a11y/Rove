import {indexPage} from "./documents.mjs";
import {load} from "cheerio";
import {calendarDate} from "./dates.mjs";
export const boards=[
 {key:"imc",org:"IMC",hosts:["job-boards.greenhouse.io","job-boards.eu.greenhouse.io","boards.greenhouse.io"]},
 {key:"twitch",org:"Twitch",hosts:["job-boards.greenhouse.io","boards.greenhouse.io"]},
 {key:"perpay",org:"Perpay",hosts:["job-boards.greenhouse.io","boards.greenhouse.io"]},
 {key:"hackerrank",org:"HackerRank",hosts:["job-boards.greenhouse.io","boards.greenhouse.io"]},
 {key:"enterpret",org:"Enterpret",hosts:["job-boards.greenhouse.io","boards.greenhouse.io"]},
 {key:"instawork",org:"Instawork",hosts:["job-boards.greenhouse.io","boards.greenhouse.io"]},
 {key:"karya",org:"Karya",hosts:["job-boards.greenhouse.io","boards.greenhouse.io"]},
 {key:"konovo",org:"Konovo",hosts:["job-boards.greenhouse.io","boards.greenhouse.io"]},
 {key:"razorpaysoftwareprivatelimited",org:"Razorpay",hosts:["job-boards.greenhouse.io","boards.greenhouse.io"]}
];
export function boardUrl(board,job){
 try{const u=new URL(job.absolute_url);
 if(u.protocol!=="https:"||u.username||u.password||u.port||!board.hosts.includes(u.hostname)||!Number.isSafeInteger(job.id)||u.pathname!=="/"+board.key+"/jobs/"+job.id)return null;
 u.search="";u.hash="";return u.href;
 }catch{return null;}
}
const clean=(value,max=300)=>typeof value==="string"?value.replace(/\s+/g," ").trim().slice(0,max):"";
function countryFor(location){
 const matches=[];
 for(const [code,re] of [["IN",/\b(india|bengaluru|bangalore|mumbai|hyderabad|gurugram|noida|pune|chennai)\b/i],["US",/\b(united states|usa|san francisco|new york|chicago|philadelphia|seattle|austin)\b/i],["GB",/\b(united kingdom|london)\b/i],["AU",/\b(australia|sydney)\b/i],["NL",/\b(netherlands|amsterdam)\b/i],["CA",/\b(canada|toronto)\b/i],["SG",/\bsingapore\b/i],["FR",/\b(france|paris)\b/i],["DE",/\b(germany|berlin|munich)\b/i],["JP",/\b(japan|tokyo)\b/i],["HK",/\bhong kong\b/i]])if(re.test(location))matches.push(code);
 return matches.length===1?matches[0]:null;
}
export function normalizeBoardJob(board,job,now){
 const title=clean(job.title),url=boardUrl(board,job);
 if(!url||!title||/\binternal\b/i.test(title)&&!/\bintern\b/i.test(title))return null;
 const early=/\b(student program(?:me)?|campus ambassador|campus crew ambassador|early insight|insight programme|pre-internship)\b/i.test(title);
 if(!early&&!/\b(intern|internship|co-op)\b/i.test(title))return null;
 const location=clean(job.location?.name),year=title.match(/\b(20\d{2})\b/)?.[0]??"Current posting";
 const levels=/\b(BS\s*[/&]\s*MS|bachelor.{0,15}(?:or|and)\s+master)\b/i.test(title)?["Undergraduate","Postgraduate"]:/\b(high school)\b/i.test(title)?["School"]:/\b(undergrad|undergraduate)\b/i.test(title)?["Undergraduate"]:/\bph\.?d\b/i.test(title)?["PhD"]:/\bmaster['’]?s\b/i.test(title)?["Postgraduate"]:null;
 const grad=title.match(/grad(?:uation)? year:\s*(?:spring|summer|fall|winter)?\s*(20\d{2})/i)?.[1];
 // Parse public HTML only to obtain a conservative explicit compensation signal. Only the cleaned public text is indexed.
 const html=load(typeof job.content==="string"?job.content:"").text();
 const text=load(html).text();
 const paid=/\bpaid internship\b|\binternship stipend\b|\bhourly (?:pay|rate|wage)\b/i.test(text);
 return {id:"gh-"+board.key+"-"+job.id,title,organisation:board.org,category:early?"Early-career programmes":/\bresearch\b/i.test(title)?"Research internships":"Industry internships",cycle:year,country:countryFor(location),location_label:location||null,remote:/\bremote\b/i.test(location)?1:null,funding:paid?"Paid":null,deadline:null,deadline_label:null,deadline_date:null,apply_url:url,source_url:url,last_checked:now,announced_date:calendarDate(job.first_published,now),status:"open",source_valid:1,demo:0,levels:levels?JSON.stringify(levels):null,graduation_years:grad?JSON.stringify([grad]):null,eligibility:"Review the official posting for degree, graduation, work authorization and other requirements. Not automatically confirmed.",summary:"Current employer listing. "+(location?"Location: "+location+". ":"")+"Apply via the official job page.",board_key:board.key};
}
export function syncBoard(db,board,payload,now){
 if(!Array.isArray(payload?.jobs)||!Number.isSafeInteger(payload?.meta?.total)||payload.meta.total!==payload.jobs.length)throw Error("Incomplete board response");
 // Validate every job ID, reject duplicate IDs and only reconcile a complete snapshot.
 if(payload.jobs.some(j=>!Number.isSafeInteger(j.id))||new Set(payload.jobs.map(j=>j.id)).size!==payload.jobs.length)throw Error("Invalid board snapshot");
 const records=payload.jobs.map(j=>normalizeBoardJob(board,j,now)).filter(Boolean);
 db.exec("BEGIN IMMEDIATE");
 try{
 const seen=new Set();
 const descriptions=new Map(payload.jobs.map(job=>[job.id,job.content]));
 for(const rec of records){const keys=Object.keys(rec);db.prepare("INSERT INTO opportunities("+keys.join(",")+") VALUES("+keys.map(()=>"?").join(",")+") ON CONFLICT(id) DO UPDATE SET "+keys.filter(k=>k!=="id").map(k=>k==="announced_date"?k+"=COALESCE(excluded."+k+",opportunities."+k+")":k+"=excluded."+k).join(",")).run(...Object.values(rec));seen.add(rec.id);
 const raw=descriptions.get(Number(rec.id.split("-").at(-1)));
 db.prepare("DELETE FROM document_chunks WHERE opportunity_id=?").run(rec.id);
 if(typeof raw==="string"){
  const page=load(load(raw).text());page("script,style,form,iframe").remove();
  const text=page("body").text().replace(/\s+/g," ").trim().slice(0,12000);
  if(text)indexPage(db,rec.source_url,text,now);
 }}
 let closed=0;for(const {id} of db.prepare("SELECT id FROM opportunities WHERE board_key=? AND status!='closed'").all(board.key)){if(!seen.has(id)){db.prepare("UPDATE opportunities SET status='closed',last_checked=? WHERE id=?").run(now,id);closed++;}}
 db.exec("COMMIT");return {published:records.length,closed};
 }catch(e){db.exec("ROLLBACK");throw e;}
}
export async function fetchBoard(board){
 const u="https://boards-api.greenhouse.io/v1/boards/"+board.key+"/jobs?content=true";
 const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(20000),headers:{Accept:"application/json"}});
 if(!r.ok)throw Error("HTTP "+r.status);
 const reader=r.body.getReader();let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>12000000){await reader.cancel();throw Error("Board response too large");}chunks.push(value);}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

