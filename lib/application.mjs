import {calendarDate} from "./dates.mjs";
import {cleanProfile,countryName} from "./profile.mjs";
export const applicationStages=["Saved","Applying","Applied","Accepted","Rejected"];
const validId=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
export function cleanTracker(raw,legacy=[]){
 const entries=new Map();
 if(Array.isArray(legacy))for(const id of legacy)if(validId(id)&&entries.size<200)entries.set(id,"Saved");
 if(raw&&typeof raw==="object"&&!Array.isArray(raw))for(const [id,stage] of Object.entries(raw))if(validId(id)&&applicationStages.includes(stage)&&(entries.has(id)||entries.size<200))entries.set(id,stage);
 return Object.fromEntries(entries);
}
const dayIST=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
export function deadlinePassed(o,now=new Date().toISOString()){
 if(o.status==="closed")return true;
 if(o.deadline&&Number.isFinite(Date.parse(o.deadline)))return Date.parse(o.deadline)<Date.parse(now);
 const date=calendarDate(o.deadline_date);
 return Boolean(date&&date<dayIST.format(new Date(now)));
}
export function deadlineCountdown(o,now=new Date().toISOString()){
 if(o.status==="closed")return {label:"Closed",urgent:false};
 const exact=o.deadline&&Number.isFinite(Date.parse(o.deadline))?Date.parse(o.deadline):null;
 const today=dayIST.format(new Date(now));
 const date=exact!==null?dayIST.format(new Date(exact)):calendarDate(o.deadline_date);
 if(!date)return null;
 const days=Math.round((Date.parse(date)-Date.parse(today))/86400000);
 if(exact!==null&&exact<Date.parse(now))return {label:"Deadline passed",urgent:false};
 if(days<0)return {label:"Date passed · source time unconfirmed",urgent:false};
 const label=days===0?"Due today":days===1?"1 day left":days+" days left";
 return {label:o.status==="upcoming"?"Upcoming · "+label:o.status==="unknown"?label+" · status unconfirmed":label,urgent:days<=3};
}
function safeDate(s){return calendarDate(s);}
export function calendarEvent(o,now=new Date().toISOString()){
 const age=Date.parse(now)-Date.parse(o.last_checked);
 if(o.status!=="open"||!o.deadline_evidence||!Number.isFinite(age)||age<0||age>48*3600000||Boolean(o.deadline)===Boolean(o.deadline_date))return null;
 const exact=o.deadline&&Number.isFinite(Date.parse(o.deadline))?new Date(o.deadline):null;
 if(exact&&exact.getTime()<=Date.parse(now))return null;
 const date=exact?null:safeDate(o.deadline_date);
 if(!exact&&!date)return null;
 if(date&&date<dayIST.format(new Date(now)))return null;
 const stamp=d=>new Date(d).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
 const start=exact?stamp(exact):date.replace(/-/g,"");
 const end=exact?stamp(exact.getTime()+60000):new Date(Date.parse(date)+86400000).toISOString().slice(0,10).replace(/-/g,"");
 const title="Application deadline: "+o.title;
 const details=o.organisation+"\n"+(exact?"The deadline is the event start. The one-minute event is only a calendar marker.":"Date only; exact deadline time not specified.")+"\nCheck official source: "+o.source_url;
 const esc=s=>String(s??"").replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");
 // Fold at 75 UTF-8 octets, including continuation space.
 const fold=line=>{let out="",n=0;for(const ch of line){const size=new TextEncoder().encode(ch).length;if(n+size>75){out+="\r\n ";n=1;}out+=ch;n+=size;}return out;};
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Rove//Deadlines//EN","CALSCALE:GREGORIAN","BEGIN:VEVENT","UID:"+o.id+"@opportunity-radar","DTSTAMP:"+stamp(now),exact?"DTSTART:"+start:"DTSTART;VALUE=DATE:"+start,exact?"DTEND:"+end:"DTEND;VALUE=DATE:"+end,"SUMMARY:"+esc(title),"DESCRIPTION:"+esc(details),"END:VEVENT","END:VCALENDAR"];
 const params=new URLSearchParams({action:"TEMPLATE",text:title,dates:start+"/"+end,details});
 return {ics:lines.map(fold).join("\r\n")+"\r\n",google:"https://calendar.google.com/calendar/render?"+params.toString()};
}
const criteria=[["nationality","nationalities","Nationality"],["residence","residences","Residence"],["level","levels","Academic level"],["year","years","Year of study"],["field","fields","Discipline"],["graduation","graduation_years","Graduation year"]];
export function eligibilityBreakdown(record,input){
 const p=cleanProfile(input);
 return criteria.map(([key,column,label])=>{
  let allowed=null;try{const v=JSON.parse(record[column]??"null");if(Array.isArray(v)&&v.length&&v.every(x=>typeof x==="string"))allowed=v;}catch{}
  const value=p[key],country=key==="nationality"||key==="residence",display=v=>country?countryName(v):v;
  return {key,label,profileValue:value?display(value):null,requirement:allowed?allowed.map(display).join(", "):null,state:!allowed?"unknown":!value?"profile_missing":allowed.includes(value)?"match":"conflict"};
 });
}
