import test from "node:test";
import assert from "node:assert/strict";
import {openDb,feed} from "../lib/db.mjs";
import {initDiscovery} from "../lib/discovery.mjs";
import {directoryLeads,travelFeedLeads,benefitsLeads,ingestIEEE,ieeeDirectory,ieeeTravelFeed} from "../lib/ieee.mjs";
import {parseTravelGrant,travelSources} from "../lib/travel-grants.mjs";
import {saveOpportunity} from "../lib/ingest.mjs";
const now="2026-12-06T00:00:00Z";
const travel="https://students.ieee.org/ieee-embs-student-travel-grants/";
const award="https://students.ieee.org/ieee-pes-india-scholarship-award/";
const dir='<div class="search-result"><div class="Plinks"><a href="'+award+'">Student Scholarship Award</a><a href="https://example.com/grant">Other grant</a><a href="/membership-benefits/">Student scholarship</a></div></div>';
const rss='<rss><channel><item><title>Travel grants</title><link>'+travel+'</link></item><item><title>Fake grant</title><link>https://example.com/grant</link></item></channel></rss>';
test("IEEE directory and RSS only yield official detail links",()=>{
 assert.deepEqual(directoryLeads(dir).map(r=>r.url),[award]);
 assert.deepEqual(travelFeedLeads(rss).map(r=>r.url),[travel]);
 assert.throws(()=>travelFeedLeads("<html></html>"));
});
test("Explorer only returns verified active opportunity links, not private metadata or examples",()=>{
 const rows=[{verified:true,status:"Active",category:"Travel Grants",title:"Travel",url:travel,createdByEmail:"test@example.com"},{verified:false,status:"Active",category:"Travel Grants",url:award},{verified:true,status:"Pending",category:"Travel Grants",url:award}];
 assert.deepEqual(benefitsLeads(rows),[{url:travel,title:"Travel"}]);
});
test("IEEE discovery queues without publishing and does not poll again within 24h",async()=>{
 const db=openDb(":memory:");initDiscovery(db);
 const options={fetchPage:async url=>({url,html:url===ieeeTravelFeed?rss:dir}),fetchExplorer:async()=>[{verified:true,status:"Active",category:"Travel Grants",title:"Travel",url:travel}]};
 const report=await ingestIEEE(db,now,options);
 assert.equal(report.queued,2);assert.equal(report.errors,0);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM opportunities").get().n,0);
 assert.equal((await ingestIEEE(db,now,options)).queued,0);
 db.close();
});
test("WIE parser selects next future deadline with correct New York offset and rejects stale or incomplete pages",()=>{
 const src=travelSources[0];const html='<h2>Application Deadlines for 2027 Events</h2><p>All deadlines take place at 11:59 PM New York Time. Must be in second year of continuous WIE membership.</p><a href="https://app.smartsheet.com/form">Apply Now</a><ul><li>1 December, 2026 – February events</li><li>1 January, 2027 – March events</li><li>1 April, 2027 – June events</li></ul>';
 const p={html,url:src.url};const rows=parseTravelGrant(src,p,now);assert.equal(rows.length,1);assert.equal(rows[0].deadline,"2027-01-02T04:59:00.000Z");assert.equal(rows[0].status,"unknown");
 assert.equal(parseTravelGrant(src,p,"2027-02-01T00:00:00Z")[0].deadline,"2027-04-02T03:59:00.000Z");
 assert.equal(parseTravelGrant(src,p,"2027-05-01T00:00:00Z").length,0);
 assert.equal(parseTravelGrant(src,{...p,html:"Travel Grants"},now).length,0);
 const db=openDb(":memory:");db.prepare("INSERT INTO sources(host,organisation) VALUES(?,?)").run("wie.ieee.org",src.org);assert.ok(saveOpportunity(db,rows[0],src.url,now));assert.equal(feed(db,{}, {all:true,category:"Conferences and travel grants",now}).items.length,1);db.close();
});
