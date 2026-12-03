import {openDb} from "../lib/db.mjs";
const db=openDb();
const rows=[
 ["demo-explore","Example early-career discovery internship","Example Technology Institute","Early-career programmes","2027","IN","Paid",["Undergraduate"],["1","2"],["Computer Science","Engineering"]],
 ["demo-scholarship","Example international masters scholarship","Example University","Scholarships","2027","DE","Fully funded",["Recent graduate","Undergraduate"],["4","5+"],null],
 ["demo-research","Example undergraduate research fellowship","Example Research Institute","Research internships","2027","JP","Paid",["Undergraduate"],null,["Computer Science","Engineering","Biological Sciences"]]
];
const stmt=db.prepare("INSERT OR REPLACE INTO opportunities(id,title,organisation,category,cycle,country,funding,source_url,last_checked,status,source_valid,demo,levels,years,fields,summary) VALUES(?,?,?,?,?,?,?, ?,?,'open',1,1,?,?,?,?)");
for(const [id,title,org,category,cycle,country,funding,levels,years,fields] of rows)stmt.run(id,title,org,category,cycle,country,funding,"https://example.org/",new Date().toISOString(),JSON.stringify(levels),years?JSON.stringify(years):null,fields?JSON.stringify(fields):null,"Synthetic fixture for profile matching; not a real opportunity.");
db.close();console.log("Seeded three synthetic demo records.");

