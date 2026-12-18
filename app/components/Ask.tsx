"use client";
import {useState,useEffect,useRef} from "react";

type Source={id:string;url:string;title:string;answer:string;checked:string};
export function Ask({category}:{category:string}){
 const [question,setQuestion]=useState("");
 const [result,setResult]=useState<{sources:Source[];mode:string}|null>(null);
 const [error,setError]=useState(false),[busy,setBusy]=useState(false);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function submit(){
  request.current?.abort();
  const controller=new AbortController();
  request.current=controller;
  setBusy(true);setError(false);setResult(null);
  try{
   const r=await fetch("/api/ask",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:question.trim(),category}),signal:controller.signal});
   if(!r.ok)throw Error();
   const data=await r.json();
   if(!controller.signal.aborted)setResult(data);
  }catch{if(!controller.signal.aborted)setError(true);}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 return <section className="ask">
  <form className="toolbar" onSubmit={e=>{e.preventDefault();void submit();}}>
    <input aria-label="Ask Rove" minLength={3} required maxLength={240} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Which research internships offer a stipend?"/>
    <button type="submit" disabled={busy||question.trim().length<3}>{busy?"Searching…":"Ask Rove"}</button>
  </form>
  <div aria-live="polite">
    {error&&<p>Couldn’t search the sources. Try again or browse the directory.</p>}
    {result&&(result.sources.length?<><h3>{result.mode==="records"?"Application deadlines":result.mode==="extractive"?"Answers from official sources":"Related source passages"}</h3>
      {result.sources.map(s=><article key={s.id}>
       <a target="_blank" rel="noopener noreferrer" href={s.url}>{s.title}</a>
       <p>{s.answer}</p>
       <small>{new URL(s.url).hostname} · Checked {new Date(s.checked).toLocaleDateString("en-GB")}</small>
      </article>)}</>:<p>I couldn’t confirm that from current sources. Try a programme name or browse the directory.</p>)}
  </div>
 </section>;
}
