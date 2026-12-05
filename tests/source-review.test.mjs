import test from "node:test";
import assert from "node:assert/strict";
import {publicIPv4,resolvePublicIPv4,readPublicPage} from "../lib/public-page.mjs";
import {registryMatch,inspectIdentity,brandingMatches,verifyPendingSources} from "../lib/source-review.mjs";
import {openDb} from "../lib/db.mjs";
import {initDiscovery,enqueue,reviewSource} from "../lib/discovery.mjs";
const now="2026-12-05T00:00:00Z";
const org={id:"https://ror.org/012345678",status:"active",domains:["example.edu"],names:[{value:"Example University",types:["ror_display"]}],links:[{type:"website",value:"https://www.example.edu"}]};
test("untrusted direct requests reject private, metadata, reserved and mapped addresses, and mixed DNS answers",async()=>{
 for(const ip of ["127.0.0.1","0.0.0.0","10.2.3.4","172.16.0.1","192.168.1.1","169.254.169.254","100.100.100.200","198.18.0.1","192.0.2.1","203.0.113.1","224.0.0.1","168.63.129.16","::ffff:127.0.0.1","::1"])assert.equal(publicIPv4(ip),false,ip);
 assert.equal(publicIPv4("8.8.8.8"),true);
 await assert.rejects(resolvePublicIPv4("evil.example",async()=>["8.8.8.8","127.0.0.1"]),/Non-public/);
 await assert.rejects(resolvePublicIPv4("localhost",async()=>["8.8.8.8"]),/Invalid public/);
});
test("every redirect is checked before connection and DNS result is pinned",async()=>{
 const calls=[];
 const read=(url,hosts)=>readPublicPage(url,hosts,{resolve:async host=>host==="internal.example"?["10.0.0.1"]:["8.8.8.8"],get:async(url,ip)=>{calls.push([url,ip]);return {status:302,location:"https://internal.example/"};}});
 await assert.rejects(read("https://example.edu/",["example.edu"]),/Unapproved/);
 await assert.rejects(read("https://example.edu/",["example.edu","internal.example"]),/Non-public/);
 assert.deepEqual(calls,[["https://example.edu/","8.8.8.8"],["https://example.edu/","8.8.8.8"]]);
});
test("registry ownership and branding must both agree; lookalikes and ambiguous records fail closed",()=>{
 assert.equal(registryMatch([org],"www.example.edu").id,org.id);
 assert.equal(registryMatch([org],"example.edu.evil.com"),null);
 assert.equal(registryMatch([org],"example-edu.com"),null);
 assert.equal(registryMatch([{...org,status:"inactive"}],"example.edu"),null);
 assert.equal(registryMatch([org,{...org,id:"https://ror.org/987654321"}],"example.edu"),null);
 const r=registryMatch([org],"www.example.edu");
 assert.equal(brandingMatches(inspectIdentity('<header><img class="logo" alt="Example University"></header><main>Internship</main>'),r),true);
 assert.equal(brandingMatches(inspectIdentity('<title>Other University</title><main>Example University</main>'),r),false);
});
test("automatic review approves registry-backed brands, holds unknowns, retires noise and preserves manual rejection",async()=>{
 const db=openDb(":memory:");try{
 initDiscovery(db);
 enqueue(db,"https://www.example.edu/scholarships","search",now);
 enqueue(db,"https://unknown.example/news","search",now);
 enqueue(db,"https://news.example/christmas-tree-collections","alert-feed",now);
 enqueue(db,"https://other.example/scholarships","search",now);
 reviewSource(db,"denied.example","Denied",false);
 assert.equal(enqueue(db,"https://denied.example/scholarship","search",now),false);
 const report=await verifyPendingSources(db,now,{lookup:async host=>host==="www.example.edu"?registryMatch([org],host):host==="other.example"?{...registryMatch([org],"www.example.edu"),domain:"other.example",sites:["other.example"]}:null,read:async url=>({url,html:url.includes("www.example.edu")?"<title>Example University</title><main>Scholarship applications</main>":"<title>Unknown site</title>"})});
 assert.equal(report.approved,1);assert.equal(report.held,2);assert.equal(report.discarded,1);
 assert.equal(db.prepare("SELECT enabled FROM sources WHERE host='www.example.edu'").get().enabled,1);
 assert.equal(db.prepare("SELECT enabled FROM sources WHERE host='denied.example'").get().enabled,0);
 assert.equal(db.prepare("SELECT 1 FROM sources WHERE host='unknown.example'").get(),undefined);
 assert.equal((await verifyPendingSources(db,now,{lookup:async()=>{throw Error("must not retry");}})).reviewed,0);
 }finally{db.close();}
});
