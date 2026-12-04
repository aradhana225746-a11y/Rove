// Calendar dates are preserved as stated by the source, not shifted to UTC.
export function calendarDate(value,now){
 if(typeof value!=="string"||!/^20\d{2}-\d{2}-\d{2}(?:$|T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$)/.test(value)||!Number.isFinite(Date.parse(value)))return null;
 const date=value.slice(0,10);
 if(new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date)return null;
 return now&&date>now.slice(0,10)?null:date;
}
const months=["January","February","March","April","May","June","July","August","September","October","November","December"];
function ordinal(day){const n=Number(day);return n+((n%100>=11&&n%100<=13)?"th":({1:"st",2:"nd",3:"rd"}[n%10]||"th"));}
export function formatDate(value){
 const date=calendarDate(value);
 if(!date)return null;
 return ordinal(date.slice(8,10))+" "+months[Number(date.slice(5,7))-1]+" "+date.slice(0,4);
}
const ist=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",day:"2-digit",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",hour12:true});
export function formatDeadline(record,withTime=false){
 if(record.deadline&&Number.isFinite(Date.parse(record.deadline))){
  const p=Object.fromEntries(ist.formatToParts(new Date(record.deadline)).map(x=>[x.type,x.value]));
  return ordinal(p.day)+" "+p.month+" "+p.year+(withTime?" · "+p.hour+":"+p.minute+" "+p.dayPeriod.toUpperCase()+" IST":"");
 }
 if(record.deadline_date&&formatDate(record.deadline_date))return formatDate(record.deadline_date)+(withTime?" (time not specified)":"");
 return formatInlineDates(record.deadline_label)||"Not specified";
}
export function formatInlineDates(value){
 return typeof value==="string"?value.replace(/\b20\d{2}-\d{2}-\d{2}\b/g,s=>formatDate(s)||s):value;
}
