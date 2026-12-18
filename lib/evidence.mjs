import {calendarDate} from "./dates.mjs";

const months="january february march april may june july august september october november december".split(" ");
const pad=n=>String(n).padStart(2,"0");
export const ambiguous=/\b(extended|extension|revised|superseded|correction|erratum|addendum|cancelled|postponed)\b/i;
const closed=/\b(?:applications?|registration|submissions?)\s+(?:are |is |have |now |has )*(?:closed|ended|no longer accepted)\b/i;
export const reportsClosure=text=>closed.test(text)||/\b(?:not|no longer)\s+(?:currently\s+)?accepting applications|\bapplications? (?:are )?not open\b/i.test(text);

// Parse only an unambiguous, explicitly labelled application cutoff.
// Fail closed for different rounds, relative deadlines and unsupported zones.
export function verifyDeadline(r,text){
 const quote=String(r.deadline_evidence??"").replace(/\s+/g," ").trim();
 if(!quote||quote.length>350||!text.includes(quote)||ambiguous.test(text)||reportsClosure(text))return null;
 const i=text.indexOf(quote),identity=String(r.opportunity_evidence??"").trim();
 if(!identity||!r.title||!identity.toLowerCase().includes(r.title.trim().toLowerCase())||
    !text.includes(identity)||Math.abs(i-text.indexOf(identity))>1200||
    !/^20\d\d$/.test(r.cycle)||text.indexOf(identity)>=i)return null;
 const years=text.slice(text.indexOf(identity),i).match(/\b20\d\d\b/g)||[];
 if(!years.length||years.some(year=>year!==r.cycle))return null;
 if((text.match(/\b(?:deadline[s]?|apply by|applications? close[sd]?)\b/gi)||[]).length!==1)return null;
 const prefix=text.slice(Math.max(0,i-65),i);
 if(/\b(?:interview|recommendation|reference|nomination|payment|enrolment|registration|document|deposit|submission|abstract|paper|visa|review|priority|early|round|finalist)s?\b[^.!?]{0,48}$/i.test(prefix))return null;
 const m=quote.match(/^(?:(?:application\s+)?deadline|applications? close[sd]?|apply by)\s*(?:is|on|:|–|-)?\s*(?:(20\d\d)-(\d\d)-(\d\d)|(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+),?\s+(20\d\d)|([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d))(?:(?:\s+at\s+|[T ,]+)(\d{1,2}):(\d\d)\s*(UTC|GMT|Z|[+-]\d\d:\d\d))?\.?$/i);
 if(!m||/^(?:\d|[ ,]*(?:at\s+)?\d{1,2}(?::|\s*(?:am|pm)\b)|\s+(?:by|at|until|or|to|through)\b|\s*[-–/]\s*\d)/i.test(text.slice(i+quote.length)))return null;
 const day=m[1]?m.slice(1,4).join("-"):[m[6]||m[9],pad(months.findIndex(name=>[name,name.slice(0,3)].includes((m[5]||m[7]).toLowerCase()))+1),pad(m[4]||m[8])].join("-");
 if(!calendarDate(day)||day.slice(0,4)!==r.cycle)return null;
 if(!m[10])return !r.deadline&&r.deadline_date===day?{deadline:null,deadline_date:day,deadline_evidence:quote}:null;
 if(+m[10]>23||+m[11]>59||r.deadline_date||!/(Z|[+-]\d\d:\d\d)$/.test(r.deadline))return null;
 const t=Date.parse(day+"T"+pad(m[10])+":"+m[11]+(/^[+-]/.test(m[12])?m[12]:"Z"));
 return Number.isFinite(t)&&t===Date.parse(r.deadline)?{deadline:new Date(t).toISOString(),deadline_date:null,deadline_evidence:quote}:null;
}

export function invalidatePage(db,url,removed=false){
 db.prepare("UPDATE opportunities SET status=?,deadline_evidence=NULL WHERE source_url=? AND board_key IS NULL AND demo=0 AND status!='closed'").run(removed?"closed":"unknown",url);
 db.prepare("DELETE FROM document_chunks WHERE opportunity_id IN (SELECT id FROM opportunities WHERE source_url=? AND board_key IS NULL)").run(url);
 // Force re-extraction on recovery, even when the previous content returns.
 db.prepare("UPDATE processed_urls SET result='recheck' WHERE url=? AND result='processed'").run(url);
}

export function publishPage(db,url,records,save){
 db.exec("BEGIN IMMEDIATE");
 try{
  const ids=records.map(record=>save(record));
  if(ids.some(id=>typeof id!=="string"||!id))throw Error("Invalid opportunity");
  db.prepare("UPDATE opportunities SET status='unknown',deadline_evidence=NULL WHERE source_url=? AND board_key IS NULL AND demo=0 AND status!='closed' AND id NOT IN (SELECT value FROM json_each(?))").run(url,JSON.stringify(ids));
  db.prepare("DELETE FROM document_chunks WHERE opportunity_id IN (SELECT id FROM opportunities WHERE source_url=? AND board_key IS NULL AND status!='open')").run(url);
  db.exec("COMMIT");
 }catch(error){db.exec("ROLLBACK");throw error;}
}
