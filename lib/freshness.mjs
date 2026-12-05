import {formatDate} from "./dates.mjs";
import {deadlinePassed} from "./application.mjs";
// This is the recorded check time, not an independent guarantee of eligibility.
export function sourceFreshness(record,now=new Date().toISOString()){
 const age=Date.parse(now)-Date.parse(record.last_checked??"");
 const valid=Number.isFinite(age)&&age>=0;
 const stale=!valid||age>48*3600000;
 const hours=Math.floor(age/3600000);
 const label=!valid?"Check time unknown":hours<1?"Checked within 1h":hours<24?"Checked "+hours+"h ago":hours<48?"Checked "+Math.floor(hours/24)+"d ago":"Checked "+Math.floor(hours/24)+"d ago";
 const status=deadlinePassed(record,now)?"Closed":record.status==="unknown"||stale?"Status unconfirmed":record.status==="upcoming"?"Upcoming":record.status==="open"?"Reported open":"Status unconfirmed";
 let host="";try{const u=new URL(record.source_url);if(u.protocol==="https:"&&!u.username&&!u.password)host=u.hostname;}catch{}
 return {label,stale,status,host,checkedDate:valid?formatDate(record.last_checked):null,canApply:status==="Reported open"};
}
