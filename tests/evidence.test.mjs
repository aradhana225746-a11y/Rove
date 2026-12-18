import test from "node:test";
import assert from "node:assert/strict";
import {verifyDeadline,publishPage,invalidatePage} from "../lib/evidence.mjs";
import {openDb} from "../lib/db.mjs";
import {saveOpportunity} from "../lib/ingest.mjs";
import {calendarEvent} from "../lib/application.mjs";

const now="2026-12-18T02:00:00Z",url="https://example.edu/a";
const r={title:"Scholarship",opportunity_evidence:"Scholarship 2027",cycle:"2027",category:"Scholarships",status:"open",deadline_date:"2027-01-15",deadline_evidence:"Deadline: 15 January 2027"};
test("reject unrelated, superseded, mixed and fabricated cutoff dates",()=>{
 const text=r.opportunity_evidence+" "+r.deadline_evidence;
 assert.equal(verifyDeadline(r,text).deadline_date,r.deadline_date);
 for(const extra of [" Deadline: 22 January 2027"," extended"," at 11:00"," Applications are closed"])assert.equal(verifyDeadline(r,text+extra),null);
 assert.equal(verifyDeadline(r,text.replace("Deadline","Reference Deadline")),null);
 assert.equal(verifyDeadline({...r,deadline_date:"2027-01-16"},text),null);
 const exact={...r,deadline_date:null,deadline:"2027-01-15T06:30:00Z",deadline_evidence:r.deadline_evidence+" at 12:00 +05:30"};
 assert.equal(verifyDeadline(exact,text+" at 12:00 +05:30").deadline,"2027-01-15T06:30:00.000Z");
});
test("partial page removal, stale checks and missing evidence disable exports",()=>{
 const db=openDb(":memory:");
 try{
 db.exec("INSERT INTO sources VALUES ('example.edu','University',1)");
 const save=x=>saveOpportunity(db,x,url,now,{returnId:true});
 const get=()=>db.prepare("SELECT * FROM opportunities WHERE title='Scholarship'").get();
 publishPage(db,url,[r],save);
 publishPage(db,url,[r],save);
 assert.equal(db.prepare("SELECT count(*) n FROM opportunity_history").get().n,0);
 assert.ok(calendarEvent(get(),now));
 assert.equal(calendarEvent(get(),"2026-12-21T00:00:00Z"),null);
 assert.equal(calendarEvent({...get(),deadline_evidence:null},now),null);
 publishPage(db,url,[{...r,title:"Other"}],save);
 assert.equal(get().status,"unknown");assert.equal(calendarEvent(get(),now),null);
 invalidatePage(db,url,true);assert.equal(get().status,"closed");
 }finally{db.close();}
});
