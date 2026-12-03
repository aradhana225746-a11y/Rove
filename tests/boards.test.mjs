import test from "node:test";
import assert from "node:assert/strict";
import {openDb,feed} from "../lib/db.mjs";
import {normalizeBoardJob,syncBoard} from "../lib/boards.mjs";
const board={key:"example",org:"Example",hosts:["job-boards.greenhouse.io"]};
const j={id:123,title:"Undergrad Software Engineering Intern (Grad Year: Spring 2028)",absolute_url:"https://job-boards.greenhouse.io/example/jobs/123",location:{name:"Bangalore, India"},content:"Paid internship"};
const now="2026-12-03T15:00:00.000Z";
test("student postings only, tenant-scoped URLs, explicit level and year",()=>{const r=normalizeBoardJob(board,j,now);assert.equal(r.country,"IN");assert.equal(r.funding,"Paid");assert.equal(r.graduation_years,'["2028"]');assert.equal(r.levels,'["Undergraduate"]');assert.equal(normalizeBoardJob(board,{...j,title:"Internal Engineer"},now),null);assert.equal(normalizeBoardJob(board,{...j,absolute_url:"https://job-boards.greenhouse.io/evil/jobs/123"},now),null);});
test("only complete snapshots close missing postings, and profile filters work",()=>{const db=openDb(":memory:");try{assert.deepEqual(syncBoard(db,board,{jobs:[j],meta:{total:1}},now),{published:1,closed:0});assert.equal(feed(db,{level:"Undergraduate",graduation:"2028"},{now}).items.length,1);assert.equal(feed(db,{level:"PhD"},{now}).items.length,0);assert.throws(()=>syncBoard(db,board,{jobs:[],meta:{total:1}},now));assert.equal(feed(db,{}, {now}).items.length,1);assert.deepEqual(syncBoard(db,board,{jobs:[],meta:{total:0}},now),{published:0,closed:1});assert.equal(feed(db,{}, {now}).items.length,0);}finally{db.close();}});

