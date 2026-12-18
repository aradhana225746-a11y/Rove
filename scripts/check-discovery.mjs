import {DatabaseSync} from "node:sqlite";
import {database} from "../lib/cloud.mjs";

// Read only. A manual replay cannot prove that cron fired.
let runs;
if(process.env.DATABASE_URL){
 const pool=database();
 try{runs=(await pool.query("SELECT * FROM rove.crawl_runs ORDER BY started_at DESC LIMIT 12")).rows;}
 finally{await pool.end();}
}else{
 const db=new DatabaseSync(process.env.RADAR_DB||"./data/radar.sqlite",{readOnly:true});
 try{runs=db.prepare("SELECT * FROM crawl_runs ORDER BY started_at DESC LIMIT 12").all();}
 finally{db.close();}
}
const now=Date.now(),hour=3600000;
const recent=runs.filter(r=>Date.parse(r.started_at)<=now&&now-Date.parse(r.started_at)<30*hour);
const entries=recent.map(r=>{
 const report=JSON.parse(r.report||"{}");
 return {start:r.started_at,finished:r.finished_at,healthy:report.health?.ok===true,
   errors:report.errors,searches:report.searches,extractions:report.extractions,fromSearch:report.searchPublished||0};
});
const cadence=entries.length>=2&&now-Date.parse(entries[0].start)<=7*hour&&entries.slice(0,2).every(r=>r.finished&&r.healthy)
 &&Math.abs(Date.parse(entries[0].start)-Date.parse(entries[1].start)-6*hour)<=hour;
const searchToPublication=entries.some(r=>r.finished&&r.healthy&&r.fromSearch>0);
console.table(entries);
console.log(JSON.stringify({cadence,searchToPublication,windowHours:30}));
if(!cadence||!searchToPublication)process.exitCode=1;
