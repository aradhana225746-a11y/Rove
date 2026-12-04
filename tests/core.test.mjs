import test from "node:test";
import assert from "node:assert/strict";
import {openDb,feed} from "../lib/db.mjs";
import {cleanProfile} from "../lib/profile.mjs";
import {validSource} from "../lib/source.mjs";
test("source allowlist rejects lookalikes, credentials and unsafe URLs",()=>{assert.equal(validSource("https://careers.example.org/apply",["careers.example.org"]),true);for(const url of ["https://careers.example.org.evil.test/","https://careers.example.org@evil.test/","http://careers.example.org","javascript:alert(1)"])assert.equal(validSource(url,["careers.example.org"]),false);});
test("profile sanitizes fields and category choices",()=>{const p=cleanProfile({nationality:"in",year:2,interests:["Scholarships","Scholarships","invalid"],level:"Undergraduate"});assert.equal(p.nationality,"IN");assert.equal(p.year,"2");assert.deepEqual(p.interests,["Scholarships"]);});
test("feed hides explicit conflicts, expired and unverified records; preserves unknown eligibility and separates demo",()=>{const db=openDb(":memory:");try{const insert=db.prepare("INSERT INTO opportunities(id,title,organisation,category,cycle,source_url,last_checked,status,source_valid,demo,years,deadline) VALUES(?,?,?,?,?,?,?,'open',?,?,?,?)");for(const [id,valid,demo,years,deadline] of [["eligible",1,0,'["2"]',null],["unknown",1,0,null,null],["conflict",1,0,'["4"]',null],["expired",1,0,null,"2020-01-01T00:00:00Z"],["unverified",0,0,null,null],["sample",1,1,null,null]])insert.run(id,id,"Example","Early-career programmes","2027","https://example.org","2026-12-03",valid,demo,years,deadline);const p={year:"2",interests:["Early-career programmes"]};assert.deepEqual(feed(db,p).items.map(x=>x.id).sort(),["eligible","unknown"]);assert.deepEqual(feed(db,p,{demo:true}).items.map(x=>x.id),["sample"]);assert.equal(feed(db,p,{limit:1}).hasMore,true);}finally{db.close();}});

test("date-only deadline is retained through the stated date in IST and stale status is unconfirmed",()=>{const db=openDb(":memory:");try{db.prepare("INSERT INTO opportunities(id,title,organisation,category,cycle,source_url,last_checked,status,source_valid,deadline_date,deadline_label) VALUES(?,?,?,?,?,?,?,'open',1,?,?)").run("date","Example","Example","Scholarships","2027","https://example.org","2026-12-01T00:00:00Z","2026-12-05","5 December (time unspecified)");const r=feed(db,{}, {now:"2026-12-05T00:00:00Z"}).items[0];assert.equal(r.status,"unknown");assert.equal(r.deadline_label,"5 December (time unspecified)");assert.equal(feed(db,{}, {now:"2026-12-05T18:29:59Z"}).items.length,1);assert.equal(feed(db,{}, {now:"2026-12-05T18:30:00Z"}).items.length,0);assert.equal(feed(db,{}, {view:"saved",saved:["date"],now:"2026-12-05T18:30:00Z"}).items[0].status,"closed");}finally{db.close();}});

test("relevance ranks stated matches and topic hints without excluding unknown disciplines; stale status sorts last",()=>{const db=openDb(":memory:");try{
 const insert=db.prepare("INSERT INTO opportunities(id,title,organisation,category,cycle,source_url,last_checked,status,source_valid,fields,levels) VALUES(?,?,?,?,?,?,?,'open',1,?,?)");
 for(const [id,title,fields,level,checked] of [["known","Research placement",'["Computer Science"]','["Undergraduate"]',"2026-12-03"],["hint","Software Intern",null,null,"2026-12-03"],["other","Finance Intern",null,null,"2026-12-03"],["conflict","Clinical intern",'["Medicine"]',null,"2026-12-03"],["stale","Software Intern",'["Computer Science"]','["Undergraduate"]',"2026-11-20"]])insert.run(id,title,"Example","Industry internships","2027","https://example.org",checked,fields,level);
 const now="2026-12-03T10:00:00Z", p={level:"Undergraduate",field:"Computer Science"};
 const items=feed(db,p,{now}).items;
 assert.deepEqual(items.map(r=>r.id),["known","hint","other","stale"]);
 assert.equal(items[0].matched_criteria,2);assert.equal(items[1].unknown_criteria,2);assert.equal(items[3].status,"unknown");
 assert.equal(feed(db,{field:"Business"},{now}).items[0].id,"other");
 assert.equal(feed(db,p,{all:true,now}).items.length,5);
 assert.equal(cleanProfile({nationality:"invalid",residence:"in"}).nationality,"");
}finally{db.close();}});
