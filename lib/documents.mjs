import {createHash} from "node:crypto";
const hash=s=>createHash("sha256").update(s).digest("hex");
export function indexPage(db,url,text,now){
 const version=hash(url+"\n"+text);
 db.prepare("INSERT OR IGNORE INTO source_snapshots VALUES(?,?,?,?)").run(version,url,text,now);
 const rows=db.prepare("SELECT id,deadline_evidence FROM opportunities WHERE source_url=? AND last_checked=? AND status='open' AND source_valid=1").all(url,now);
 const put=db.prepare("INSERT OR IGNORE INTO document_chunks VALUES(?,?,?,?)");
 for(const row of rows){
  db.prepare("DELETE FROM document_chunks WHERE opportunity_id=?").run(row.id);
  // A multi-programme document cannot support cross-programme claims.
  const body=rows.length===1?text:row.deadline_evidence||"";
  let block="";
  function flush(){
   if(block.length>10)put.run(hash(row.id+version+block),row.id,version,block);
   block="";
  }
  for(const sentence of body.split(/(?<=[.!?])\s+|\n+/)){
   if(block.length+sentence.length>650)flush();
   if(sentence.length<=650)block=(block+" "+sentence).trim();
  }
  flush();
 }
}
export function terms(s){
 const stop=new Set("are the for with from and how what which looking find want show this can about there into does that abroad student students open internships internship".split(" "));
 return [...new Set(s.toLowerCase().match(/[a-z0-9]+/g)?.filter(w=>w.length>=2&&!stop.has(w))||[])].slice(0,24);
}
// A compact local feature vector for offline use. Concept groups bridge common
// student query terms. A learned model can replace it via the embeddings API.
export function features(text){
 const v=Array(256).fill(0);
 for(const w of terms(text)){
  const key=Number.parseInt(hash(w).slice(0,4),16)%240;
  v[key]++;
 }
 const concepts=[/intern|placement|trainee/i,/undergrad|bachelor|b\.?tech/i,/scholarship|bursary|financial aid/i,/grant|funding|funded/i,/stipend|paid|salary/i,/computer science|software|computing|\bcs\b/i,/artificial intelligence|machine learning|\bai\b|\bml\b/i,/research|laborator|scientific/i,/remote|online|work from home/i,/travel|conference/i,/graduate|masters?|phd/i,/women|female/i,/engineering|engineer/i,/hackathon|competition/i,/fellowship|fellow/i,/eligib|requirement/i];
 concepts.forEach((re,i)=>{if(re.test(text))v[240+i]=2;});
 return v;
}
