import test from "node:test";
import assert from "node:assert/strict";
import {leadPriority} from "../lib/relevance.mjs";
import {openDb} from "../lib/db.mjs";
import {initDiscovery,enqueue,reviewSource,nextCandidates,deferCandidate} from "../lib/discovery.mjs";
import {ingestAlerts} from "../lib/alerts.mjs";
const now="2026-12-03T12:00:00Z",url="https://example.edu/";
test("filter only narrow irrelevant signals, retain ambiguous and interdisciplinary opportunities",()=>{
 for(const title of ["High Surf Advisory","Watercraft Racing Results","Crypto Trading Bonus","Token Airdrop"])assert.equal(leadPriority({title}),0,title);
 for(const title of ["Cryptocurrency research internship","Surf science student scholarship","Watercraft racing engineering competition","AI residency","Summer school for artists"])assert.equal(leadPriority({title}),2,title);
 assert.equal(leadPriority({title:"Apply now"}),1);
 assert.equal(leadPriority({url:url+"research-internship"}),2);
 assert.equal(leadPriority({origin:"corners-lead"}),3);
});
test("curated leads rank first, higher duplicate priority survives, backoff and approval remain enforced",()=>{
 const db=openDb(":memory:");try{initDiscovery(db);
 reviewSource(db,"example.edu","Example",true);
 enqueue(db,url+"ordinary","search",now);
 enqueue(db,url+"research-internship","alert-feed",now);
 enqueue(db,url+"merck","corners-lead",now);
 enqueue(db,url+"merck","alert-feed",now);
 enqueue(db,url+"surf-advisory","alert-feed",now);
 enqueue(db,"https://unknown.example/apply","corners-lead",now);
 assert.deepEqual(nextCandidates(db,now).map(x=>x.url),[url+"merck",url+"research-internship",url+"ordinary"]);
 deferCandidate(db,url+"merck",now);
 assert.deepEqual(nextCandidates(db,now).map(x=>x.url),[url+"research-internship",url+"ordinary"]);
 }finally{db.close();}
});
test("irrelevant alert skipped before source review; unclear alert retained",async()=>{
 const db=openDb(":memory:");try{initDiscovery(db);const report=await ingestAlerts(db,"https://www.google.com/alerts/feeds/example/feed",now,{fetchFeed:async()=>[{url:"https://news.example/surf-advisory",title:"High surf advisory"},{url:"https://unknown.example/apply",title:"Call for applications"}]});assert.equal(report.filtered,1);assert.equal(report.queued,1);assert.deepEqual(db.prepare("SELECT host FROM pending_sources").all().map(x=>x.host),["unknown.example"]);}finally{db.close();}
});
