import {load} from "cheerio";
import {canonical,readPage,contentHash} from "./ingest.mjs";
import {enqueue} from "./discovery.mjs";
const host="opportunitiescorners.com";
export const cornersFeed="https://"+host+"/feed/";
const allowed=[host,"www."+host];
function articleURL(raw){const u=canonical(raw);if(!u)return null;const p=new URL(u);return allowed.includes(p.hostname)&&/^\/[a-z0-9-]+\/$/.test(p.pathname)&&!p.search?u:null;}
export function cornersArticles(xml){
 const $=load(xml,{xmlMode:true});
 if(!$("rss > channel").length)throw Error("Expected RSS");
 return [...new Set($("rss > channel > item > link").map((_,e)=>articleURL($(e).text())).get().filter(Boolean))].slice(0,10);
}
export function cornersOfficialLinks(html){
 const $=load(html);$("script,style,nav,footer,aside,header").remove();
 const root=$("article .entry-content,article .td-post-content,article .post-content").first();
 const container=root.length?root:$("article").first();
 if(!container.length)return [];
 return [...new Set(container.find("a[href]").map((_,e)=>{
 const link=$(e),label=link.text().trim(),url=canonical(link.attr("href"));
 if(!url||!/(?:\bapply\b|\bofficial\b|application (?:form|portal|website|link)|\bvisit (?:the )?(?:website|official)\b)/i.test(label))return null;
 const u=new URL(url);
 if(allowed.includes(u.hostname)||/(^|\.)(?:instagram\.com|facebook\.com|t\.me|telegram\.me|youtube\.com|youtu\.be|whatsapp\.com|reddit\.com|linkedin\.com|twitter\.com|x\.com|bit\.ly|linktr\.ee|google\.com)$/.test(u.hostname)||[...u.searchParams.keys()].some(k=>/token|secret|password|auth|signature|session|api[_-]?key/i.test(k)))return null;
 return url;
 }).get().filter(Boolean))].slice(0,4);
}
export async function ingestCorners(db,now,{fetchPage=readPage,extra=[]}={}){
 const result={articles:0,links:0,queued:0,errors:0};
 let urls=[];
 try{const rss=await fetchPage(cornersFeed,allowed);urls=cornersArticles(rss.html);}catch{result.errors++;}
 for(const u of [...new Set([...urls,...extra.map(articleURL).filter(Boolean)])].slice(0,10)){
 // A third-party lead is never a publishable opportunity source.
 const prev=db.prepare("SELECT checked_at FROM processed_urls WHERE url=? AND result='lead-processed'").get(u);
 if(prev&&Date.parse(now)-Date.parse(prev.checked_at)<3*86400000)continue;
 try{const p=await fetchPage(u,allowed);const links=cornersOfficialLinks(p.html);
 result.articles++;result.links+=links.length;
 db.exec("BEGIN IMMEDIATE");
 try{for(const url of links)if(enqueue(db,url,"corners-lead",now))result.queued++;
 db.prepare("INSERT INTO processed_urls(url,content_hash,checked_at,result) VALUES(?,?,?,'lead-processed') ON CONFLICT(url) DO UPDATE SET content_hash=excluded.content_hash,checked_at=excluded.checked_at,result=excluded.result").run(u,contentHash(p.html),now);db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}
 }catch{result.errors++;}
 }
 return result;
}
