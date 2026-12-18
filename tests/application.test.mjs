import test from "node:test";
import assert from "node:assert/strict";
import {cleanTracker,deadlineCountdown,deadlinePassed,calendarEvent,eligibilityBreakdown} from "../lib/application.mjs";
import {openDb,feed} from "../lib/db.mjs";
const now="2026-12-05T06:00:00Z";
test("tracker migrates old bookmarks and validates stages and identifiers",()=>{
 assert.deepEqual(cleanTracker({a:"Applied",b:"Invalid",c:"Accepted"},["a","d"]),{a:"Applied",d:"Saved",c:"Accepted"});
 assert.equal(Object.keys(cleanTracker(null,Array.from({length:220},(_,i)=>"id"+i))).length,200);
});
test("countdown handles exact, date-only, upcoming, rolling and closed deadlines",()=>{
 assert.equal(deadlineCountdown({status:"open",deadline:"2026-12-05T10:00:00Z"},now).label,"Due today");
 assert.equal(deadlineCountdown({status:"open",deadline_date:"2026-12-06"},now).label,"1 day left");
 assert.equal(deadlineCountdown({status:"open",deadline_date:"2026-12-04"},now).label,"Date passed · source time unconfirmed");
 assert.equal(deadlineCountdown({status:"unknown",deadline_date:"2026-12-07"},now).label,"2 days left · status unconfirmed");
 assert.equal(deadlineCountdown({status:"closed"},now).label,"Closed");
 assert.equal(deadlineCountdown({status:"open",deadline_label:"Rolling applications"},now),null);
});
test("calendar exports exact UTC timestamps and date-only all-day events without guessing a time",()=>{
 const o={id:"a",last_checked:now,deadline_evidence:"Application deadline",title:"Example, research",organisation:"University",source_url:"https://example.edu/a",status:"open"};
 let e=calendarEvent({...o,deadline:"2026-12-06T10:00:00Z"},now);
 assert.match(e.ics,/DTSTART:20261206T100000Z/);assert.match(e.ics,/DTEND:20261206T100100Z/);assert.match(e.ics,/SUMMARY:Application deadline: Example\\, research/);
 e=calendarEvent({...o,deadline_date:"2026-12-06"},now);
 assert.match(e.ics,/DTSTART;VALUE=DATE:20261206/);assert.match(e.ics,/DTEND;VALUE=DATE:20261207/);
 assert.equal(new URL(e.google).searchParams.get("dates"),"20261206/20261207");
 assert.equal(calendarEvent({...o,deadline_label:"Rolling"},now),null);
 assert.equal(calendarEvent({...o,status:"closed",deadline_date:"2026-12-06"},now),null);
});
test("eligibility distinguishes matches, conflicts and missing information even in Explore",()=>{
 const b=eligibilityBreakdown({nationalities:'["IN"]',levels:'["PhD"]',fields:'["Computer Science"]'},{nationality:"IN",level:"Undergraduate"});
 assert.equal(b.find(x=>x.key==="nationality").state,"match");assert.equal(b.find(x=>x.key==="level").state,"conflict");assert.equal(b.find(x=>x.key==="field").state,"profile_missing");assert.equal(b.find(x=>x.key==="year").state,"unknown");
 const db=openDb(":memory:");try{db.prepare("INSERT INTO opportunities(id,title,organisation,category,cycle,source_url,last_checked,status,source_valid,levels) VALUES(?,?,?,?,?,?,?,?,?,?)").run("a","Example","University","Scholarships","2027","https://example.edu",now,"open",1,'["PhD"]');const r=feed(db,{level:"Undergraduate"},{all:true,now}).items[0];assert.equal(r.eligibility_breakdown.find(x=>x.key==="level").state,"conflict");assert.equal("levels" in r,false);}finally{db.close();}
});

test("loaded discovery cards expire at midnight IST while date-only deadlines remain valid through the day",()=>{const o={status:"open",deadline_date:"2026-12-05"};assert.equal(deadlinePassed(o,"2026-12-05T18:29:59Z"),false);assert.equal(deadlinePassed(o,"2026-12-05T18:30:00Z"),true);assert.equal(deadlinePassed({status:"open",deadline:"2026-12-05T18:40:00Z"},"2026-12-05T18:30:00Z"),false);assert.equal(deadlinePassed({status:"open",deadline_label:"Rolling"},"2026-12-05T18:30:00Z"),false);});
