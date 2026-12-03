import test from "node:test";
import assert from "node:assert/strict";
import {openDb,feed} from "../lib/db.mjs";
test("search, closing, new and saved views work without confusing refresh with discovery",()=>{
 const db=openDb(":memory:"),now="2026-12-03T10:00:00Z";
 try{
 const put=db.prepare("INSERT INTO opportunities(id,title,organisation,category,cycle,source_url,last_checked,status,source_valid,demo,deadline,first_seen) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
 for(const [id,title,status,deadline,first,valid,demo] of [
 ["a","AI research internship","open","2026-12-05T10:00:00Z",now,1,0],
 ["b","Business scholarship","open","2027-01-01T10:00:00Z","2026-11-10T10:00:00Z",1,0],
 ["c","Expired research internship","closed","2026-12-01T10:00:00Z",now,1,0],
 ["d","Fake listing","open","2026-12-05T10:00:00Z",now,0,0],
 ["e","Demo research internship","open","2026-12-05T10:00:00Z",now,1,1],
 ["f","Upcoming research internship","upcoming","2026-12-05T10:00:00Z",now,1,0]
 ])put.run(id,title,"Example",id==="b"?"Scholarships":"Research internships","2027","https://example.edu/"+id,now,status,valid,demo,deadline,first);
 assert.deepEqual(feed(db,{},{view:"closing",now}).items.map(x=>x.id),["a"]);
 assert.deepEqual(feed(db,{},{view:"new",now}).items.map(x=>x.id).sort(),["a","f"]);
 assert.deepEqual(feed(db,{},{view:"saved",saved:["c","d","e","a","a"],now}).items.map(x=>x.id),["a","c"]);
 assert.deepEqual(feed(db,{},{view:"explore",query:"AI research",now}).items.map(x=>x.id),["a"]);
 assert.deepEqual(feed(db,{},{view:"explore",query:"%",now}).items,[]);
 assert.deepEqual(feed(db,{},{view:"explore",category:"Scholarships",now}).items.map(x=>x.id),["b"]);
 db.prepare("UPDATE opportunities SET last_checked=? WHERE id='b'").run(now);
 assert.equal(feed(db,{},{view:"new",now}).items.some(x=>x.id==="b"),false);
 assert.deepEqual(feed(db,{},{view:"saved",saved:[],now}),{items:[],hasMore:false});
 }finally{db.close();}
});
