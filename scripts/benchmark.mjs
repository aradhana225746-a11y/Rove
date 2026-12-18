// Labelled *export* decisions. null means there is no single supported future
// application cutoff for this programme. No clock, API provider or database needed.
import {readFileSync} from "node:fs";
import {validateExtraction} from "../lib/antigravity.mjs";
import {calendarEvent} from "../lib/application.mjs";

const now="2026-12-18T01:00:00.000Z",day="2027-01-15",time="2027-01-15T06:30:00.000Z";
const quote="Deadline: 15 January 2027";
const normal="Rose Scholarship 2027. Applications are open. ";
const examples=[
 // label, text after heading, model quote, proposed date, correct export, optional heading
 ["plain",quote,quote,day,day],
 ["ISO","Apply by 2027-01-15","Apply by 2027-01-15",day,day],
 ["ordinal","Applications close on January 15th, 2027","Applications close on January 15th, 2027",day,day],
 ["UTC",quote+" at 06:30 UTC",quote+" at 06:30 UTC",time,time],
 ["offset",quote+" at 12:00 +05:30",quote+" at 12:00 +05:30",time,time],
 ["abbreviated month","Deadline: 15 Jan 2027","Deadline: 15 Jan 2027",day,day],
 ["incorrect prediction",quote,quote,"2027-01-16",day],
 ["fabricated evidence","See instructions online.",quote,day,null],
 ["reference","Reference "+quote,quote,day,null],
 ["ambiguous rounds",quote+". Deadline: 22 January 2027",quote,day,null],
 ["withdrawn",quote+". Applications are closed.",quote,day,null],
 ["earlier cycle",quote,quote,day,null,"Rose Scholarship 2026. Applications are open. "],
 ["unconfirmed zone",quote+" at 12:00",quote,day,null],
 ["time omitted",quote+" at 5 pm",quote,day,null],
 ["time invented",quote,quote,time,day],
 ["extended",quote+". Extended to 19 January 2027.",quote,day,"2027-01-19"],
 ["impossible date","Deadline: 31 February 2027","Deadline: 31 February 2027","2027-02-31",null],
 ["negated status","We are not accepting applications. "+quote,quote,day,null]
];
const cases=examples.map(([label,suffix,evidence,value,expected,heading=normal])=>({
 label,expected,now,text:heading+suffix,
 record:{title:"Rose Scholarship",cycle:"2027",category:"Scholarships",status:"open",opportunity_evidence:"Rose Scholarship",
 status_evidence:"Applications are open",deadline_evidence:evidence,...(value.includes("T")?{deadline:value}:{deadline_date:value})}
}));
const filename=process.argv[2];
const {samples,timings=[]}=filename?JSON.parse(readFileSync(filename,"utf8")):{samples:cases};
const wrong=[],missed=[];
let correct=0,positive=0;
for(const {label,expected,record,text,now} of samples){
 if(!label||!text||!record||!Number.isFinite(Date.parse(now))||(expected!==null&&!Number.isFinite(Date.parse(expected))))throw Error("Incomplete sample");
 const url="https://example.edu/apply";
 const [r]=validateExtraction({records:[record]},{url,text,links:[]},now);
 const result=r&&calendarEvent({...r,id:"a",organisation:"University",source_url:url,last_checked:now},now)?r.deadline||r.deadline_date:null;
 if(expected)positive++;
 if(result&&result===expected)correct++;
 if(result&&result!==expected)wrong.push(label);
 if(expected&&result!==expected)missed.push(label);
}
const rate=(n,d)=>d?Number((100*n/d).toFixed(1)):null;
const savings=timings.map(({manualSeconds,roveSeconds})=>{
 if(![manualSeconds,roveSeconds].every(v=>Number.isFinite(v)&&v>0))throw Error("Invalid timings");
 return manualSeconds-roveSeconds;
}).sort((a,b)=>a-b);
const mid=Math.floor(savings.length/2);
console.log(JSON.stringify({dataset:filename?"user-supplied":"synthetic",cases:samples.length,eligible:positive,correctExports:correct,
 precisionPercent:rate(correct,correct+wrong.length),recallPercent:rate(correct,positive),wrongExports:wrong,missed,
 timedPairs:savings.length,medianSecondsSaved:savings.length?(savings[mid]+savings[savings.length-1-mid])/2:null},null,2));
if(wrong.length||(!filename&&correct<6))process.exitCode=1;
