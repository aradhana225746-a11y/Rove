import test from "node:test";
import assert from "node:assert/strict";
import {sourceFreshness} from "../lib/freshness.mjs";
const now="2026-12-06T00:00:00Z";
const r={status:"open",last_checked:"2026-12-05T18:00:00Z",source_url:"https://example.edu/opportunity",deadline:"2027-01-01T00:00:00Z"};
test("fresh source reports the actual recorded age and host",()=>{
 const f=sourceFreshness(r,now);assert.equal(f.label,"Checked 6h ago");assert.equal(f.host,"example.edu");assert.equal(f.status,"Reported open");assert.equal(f.canApply,true);
});
test("stale, missing or future check timestamps never confirm applications",()=>{
 for(const last_checked of ["2026-12-03T00:00:00Z",null,"invalid","2026-12-07T00:00:00Z"]){const f=sourceFreshness({...r,last_checked},now);assert.equal(f.stale,true);assert.equal(f.canApply,false);assert.equal(f.status,"Status unconfirmed");}
});
test("fresh source is not proof of open status; expired dates override open",()=>{
 assert.equal(sourceFreshness({...r,status:"unknown"},now).canApply,false);
 assert.equal(sourceFreshness({...r,status:"upcoming"},now).status,"Upcoming");
 assert.equal(sourceFreshness({...r,deadline:"2026-12-05T00:00:00Z"},now).status,"Closed");
});
