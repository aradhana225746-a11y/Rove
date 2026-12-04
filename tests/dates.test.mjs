import test from "node:test";
import assert from "node:assert/strict";
import {calendarDate,formatDate,formatDeadline,formatInlineDates} from "../lib/dates.mjs";
import {announcementDate} from "../lib/announcement.mjs";
import {openDb,feed} from "../lib/db.mjs";
import {syncBoard} from "../lib/boards.mjs";
const now="2026-12-05T00:00:00Z";
test("calendar dates preserve source day; deadlines display consistently in IST",()=>{
 assert.equal(formatDate("2026-12-03T23:30:00-05:00"),"3rd December 2026");
 for(const [day,suffix] of [[1,"st"],[2,"nd"],[3,"rd"],[11,"th"],[12,"th"],[13,"th"],[19,"th"],[21,"st"],[22,"nd"],[23,"rd"],[31,"st"]])assert.equal(formatDate("2026-01-"+String(day).padStart(2,"0")),day+suffix+" January 2026");
 assert.equal(calendarDate("2026-02-30"),null);
 assert.equal(calendarDate("2027-01-01",now),null);
 assert.equal(formatDeadline({deadline:"2026-12-03T22:00:00Z"}),"4th December 2026");
 assert.equal(formatDeadline({deadline_date:"2026-12-03"},true),"3rd December 2026 (time not specified)");
 assert.equal(formatDeadline({deadline_label:"Rolling applications"}),"Rolling applications");
 assert.equal(formatInlineDates("Due 2026-12-03"),"Due 3rd December 2026");
});
test("only specific matching original announcement metadata is accepted",()=>{
 const record={title:"Example Research Internship 2027",cycle:"2027"};
 const html=o=>({html:'<script type="application/ld+json">'+JSON.stringify(o)+'</script>'});
 assert.equal(announcementDate(html({"@type":"JobPosting",title:record.title,datePosted:"2026-11-30",dateModified:"2026-12-03"}),record,now),"2026-11-30");
 assert.equal(announcementDate(html({"@type":"NewsArticle",headline:"Unrelated announcement",datePublished:"2026-11-30"}),record,now),null);
 assert.equal(announcementDate(html({"@type":"WebPage",name:record.title,datePublished:"2026-11-30"}),record,now),null);
 assert.equal(announcementDate(html({"@type":"NewsArticle",headline:record.title,dateModified:"2026-11-30"}),record,now),null);
 assert.equal(announcementDate(html({"@type":"JobPosting",title:record.title,datePosted:"2026-11-30"}),{...record,cycle:"Rolling"},now),null);
});
test("board first_published is stored and never replaced by updated_at or discovery date",()=>{
 const db=openDb(":memory:"),board={key:"example",org:"Example",hosts:["job-boards.greenhouse.io"]},job={id:123,title:"Research Intern",absolute_url:"https://job-boards.greenhouse.io/example/jobs/123",first_published:"2026-11-30T23:00:00-05:00",updated_at:now};
 try{syncBoard(db,board,{jobs:[job],meta:{total:1}},now);assert.equal(feed(db,{},{now}).items[0].announced_date,"2026-11-30");syncBoard(db,board,{jobs:[{...job,first_published:null}],meta:{total:1}},now);assert.equal(feed(db,{},{now}).items[0].announced_date,"2026-11-30");}finally{db.close();}
});
