import {load} from "cheerio";
import {calendarDate} from "./dates.mjs";
const normalized=s=>String(s??"").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function matchesTitle(a,b){
 const x=normalized(a),y=normalized(b);
 return x.length>=18&&y.length>=18&&(x===y||(" "+x+" ").includes(" "+y+" ")||(" "+y+" ").includes(" "+x+" "));
}
// Use original posting/publication metadata only for a matching specific announcement.
// Never use updated_at, dateModified, RSS dates, first_seen or generic page creation.
export function announcementDate(page,record,now=new Date().toISOString()){
 if(record.cycle==="Rolling")return null;
 const $=load(page.html), candidates=new Set();
 function add(value){const d=calendarDate(value,now);if(d)candidates.add(d);}
 function visit(o){
  if(!o||typeof o!=="object")return;
  if(Array.isArray(o)){for(const x of o)visit(x);return;}
  const types=[o["@type"]].flat().map(t=>String(t).split("/").pop());
  const title=o.headline||o.title||o.name;
  if(matchesTitle(title,record.title)){
   if(types.includes("JobPosting"))add(o.datePosted);
   if(types.some(t=>["Article","NewsArticle","BlogPosting"].includes(t)))add(o.datePublished);
  }
  if(o["@graph"])visit(o["@graph"]);
  if(o.mainEntity)visit(o.mainEntity);
 }
 $('script[type="application/ld+json"]').each((_,e)=>{try{visit(JSON.parse($(e).text()));}catch{}});
 // Article metadata must belong to an announcement whose title matches this opportunity.
 const pageTitle=$('meta[property="og:title"]').attr("content")||$("h1").first().text();
 if(matchesTitle(pageTitle,record.title)){
  $('meta[property="article:published_time"],meta[itemprop="datePublished"]').each((_,e)=>add($(e).attr("content")));
  $('time[itemprop="datePublished"],time[itemprop="datePosted"]').each((_,e)=>add($(e).attr("datetime")));
 }
 return candidates.size===1?[...candidates][0]:null;
}
