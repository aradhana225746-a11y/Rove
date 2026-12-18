"use client";
import { useEffect,useRef,useState } from "react";
import { OpportunityHero } from "./components/OpportunityHero";
import {Ask} from "./components/Ask";
import { useOpportunityMotion } from "./useOpportunityMotion";
import {applicationStages,cleanTracker,deadlineCountdown,deadlinePassed,calendarEvent} from "../lib/application.mjs";
import {sourceFreshness} from "../lib/freshness.mjs";
import {formatDate,formatDeadline,formatInlineDates} from "../lib/dates.mjs";
import { categories, levels, disciplines, fundingOptions, emptyProfile, cleanProfile, countryCodes, countryName } from "../lib/profile.mjs";
type View="for-you"|"explore"|"closing"|"new"|"saved";
type Profile=ReturnType<typeof cleanProfile>;
type Criterion={key:string;label:string;profileValue:string|null;requirement:string|null;state:string};
type Opportunity={eligibility_breakdown:Criterion[];id:string;title:string;organisation:string;category:string;cycle:string;country:string|null;location_label:string|null;funding:string|null;deadline:string|null;deadline_evidence:string|null;deadline_label:string|null;deadline_date:string|null;first_seen:string|null;announced_date:string|null;apply_url:string|null;source_url:string;last_checked:string;status:string;eligibility:string|null;summary:string|null;matched_criteria:number;unknown_criteria:number;relevance:number};
const KEY="rove.profile.v1",SAVED_KEY="rove.saved.v1",TRACKER_KEY="rove.tracker.v1";
// Preserve data from the previous brand on the same origin. Never overwrite newer storage.
function migratedStorage(key:string){const current=localStorage.getItem(key);if(current!==null)return current;const previous=localStorage.getItem(key.replace(/^rove\./,"opportunity-radar."));if(previous!==null){try{localStorage.setItem(key,previous);}catch{}}return previous;}
const views:[View,string][]=[["for-you","For you"],["explore","Explore all"],["closing","Closing soon"],["new","Newly added"],["saved","Saved"]];
const countries=countryCodes.map(code=>({code,name:countryName(code)})).sort((a,b)=>a.name.localeCompare(b.name));
export default function Home(){
  const [ready,setReady]=useState(false),[profile,setProfile]=useState<Profile|null>(null),[draft,setDraft]=useState<Profile>(emptyProfile),[edit,setEdit]=useState(false),[view,setView]=useState<View>("explore"),[items,setItems]=useState<Opportunity[]>([]),[more,setMore]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(""),[storageError,setStorageError]=useState("");
  const [tracker,setTracker]=useState<Record<string,string>>({}),[stageFilter,setStageFilter]=useState(""),[clock,setClock]=useState(()=>new Date().toISOString());
  const [asking,setAsking]=useState(false),[compact,setCompact]=useState(false);
  const saved=Object.keys(tracker);
  const stageFor=(id:string)=>Object.hasOwn(tracker,id)?tracker[id]:"";
  useEffect(()=>{const timer=setInterval(()=>setClock(new Date().toISOString()),60000);return ()=>clearInterval(timer);},[]);
  const [search,setSearch]=useState(""),[query,setQuery]=useState(""),[category,setCategory]=useState(""),[retry,setRetry]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const [detail,setDetail]=useState<Opportunity|null>(null);
  useEffect(()=>{if(detail)dialog.current?.showModal();},[detail]);
  const active=useRef<AbortController|null>(null),offset=useRef(0);
  const all=view==="explore"||view==="saved"||!profile;
  useEffect(()=>{try{const value=migratedStorage(KEY);if(value){const p=cleanProfile(JSON.parse(value));setProfile(p);setDraft(p);}else{setView("explore");}const bookmarks=JSON.parse(migratedStorage(SAVED_KEY)||"[]");const stored=migratedStorage(TRACKER_KEY);setTracker(Object.fromEntries(Object.entries(cleanTracker(stored?JSON.parse(stored):null,stored?[]:bookmarks) as Record<string,string>).filter(([id])=>!id.startsWith("demo-"))));}catch{setView("explore");}setReady(true);},[]);
  const savedFilter=view==="saved"?JSON.stringify(saved.filter(id=>!stageFilter||tracker[id]===stageFilter)):"[]";
  const requestKey=JSON.stringify({profile,view,query,category,savedFilter,retry,edit,ready});
  async function fetchPage(reset:boolean,controller:AbortController){
    setLoading(true);setError("");
    try{const r=await fetch("/api/opportunities",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({profile,all,view,query,category,saved:JSON.parse(savedFilter),offset:reset?0:offset.current}),signal:controller.signal});if(!r.ok)throw Error();const d=await r.json();if(controller.signal.aborted)return;offset.current=(reset?0:offset.current)+d.items.length;setItems(old=>reset?d.items:[...old,...d.items.filter((x:Opportunity)=>!old.some(o=>o.id===x.id))]);setMore(d.hasMore);}catch{if(!controller.signal.aborted)setError("Unable to load opportunities.");}finally{if(!controller.signal.aborted)setLoading(false);}
  }
  useEffect(()=>{active.current?.abort();if(!ready||edit)return;const controller=new AbortController();active.current=controller;offset.current=0;setItems([]);setMore(false);void fetchPage(true,controller);return ()=>controller.abort();},[requestKey]);
  function chooseView(v:View){setAsking(false);setView(v);setStageFilter("");setSearch("");setQuery("");setCategory("");}
  function updateStage(id:string,stage:string){
    const next={...tracker};if(stage)next[id]=stage;else delete next[id];
    if(Object.keys(next).length>200){setStorageError("Maximum 200 tracked opportunities.");return;}
    setTracker(next);try{localStorage.setItem(TRACKER_KEY,JSON.stringify(next));setStorageError("");}catch{setStorageError("Tracker could not be saved in this browser.");}
  }
  function toggleSaved(id:string){updateStage(id,saved.includes(id)?"":"Saved");}
  function calendarLink(o:Opportunity,format:string){
    return "/api/calendar?"+new URLSearchParams({id:o.id,format,expected:o.deadline||o.deadline_date||""});
  }
  function countdown(o:Opportunity){const c=deadlineCountdown(o,clock);return c?<span className={"countdown"+(c.urgent?" urgent":"")}>{c.label}</span>:null;}
  function change(key:keyof Profile,value:string|string[]){setDraft(p=>({...p,[key]:value}));}
  function save(e:React.FormEvent){e.preventDefault();const p=cleanProfile(draft);try{localStorage.setItem(KEY,JSON.stringify(p));setStorageError("");}catch{setStorageError("Profile cannot be saved in this browser.");}setProfile(p);setDraft(p);setEdit(false);chooseView("for-you");}
  function loadMore(){if(loading||!more)return;active.current?.abort();const controller=new AbortController();active.current=controller;void fetchPage(false,controller);}
  const select=(label:string,key:keyof Profile,options:string[])=><label>{label}<select value={String(draft[key])} onChange={e=>change(key,e.target.value)}><option value="">Not specified</option>{options.map(v=><option key={v}>{v}</option>)}</select></label>;
  const countrySelect=(label:string,key:"nationality"|"residence")=><label>{label}<select value={draft[key]} onChange={e=>change(key,e.target.value)}><option value="">Not specified</option>{countries.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label>;
  function openDiscover(){
    if(view==="saved")chooseView(profile?"for-you":"explore");
    setEdit(false);
  }

  function openSaved(){
    if(view!=="saved")chooseView("saved");
    setEdit(false);
  }

  function openProfile(){
    if(edit)return;
    setDraft(profile||emptyProfile);
    setEdit(true);
  }

  const visibleItems=view==="saved"?items:items.filter(o=>!deadlinePassed(o,clock));
  const main=useRef<HTMLElement>(null);
  const motionView=edit?"profile":view==="saved"?"saved":"discover";
  useOpportunityMotion(main,motionView,ready);
  if(!ready)return <main>Loading…</main>;
  return <main ref={main}>
    <header className="site-header">
      <button type="button" className="text-button home-mark" aria-label="Rove home" onClick={()=>{chooseView("explore");setEdit(false);window.scrollTo(0,0);}}>✳</button>
      <nav className="primary-nav" aria-label="Main navigation">
        <button type="button" aria-current={!edit&&view!=="saved"?"page":undefined} onClick={openDiscover}>Discover</button>
        <button type="button" aria-current={!edit&&view==="saved"?"page":undefined} onClick={openSaved}>Saved{saved.length>0?` (${saved.length})`:""}</button>
        <button type="button" aria-current={edit?"page":undefined} onClick={openProfile}>Profile</button>
      </nav>
    </header>
    {!edit&&view!=="saved"&&<>
      <OpportunityHero />

    </>}
  {storageError&&<p role="alert">{storageError}</p>}
  {edit?<section aria-labelledby="profile-heading">
    <div className="page-intro">
      <h1 id="profile-heading">Your academic profile</h1>
      <p>Use your academic details and interests to find relevant opportunities. Your profile is saved in this browser.</p>
    </div>
    <form className="profile-form" onSubmit={save}>
      <fieldset className="profile-section">
        <legend>Academic details</legend>
        <div className="fields">
          {select("Academic level","level",levels)}
          {select("Year of study","year",["1","2","3","4","5+"])}
          {select("Discipline","field",disciplines)}
          <label>Expected graduation year<input inputMode="numeric" maxLength={4} value={draft.graduation} onChange={e=>change("graduation",e.target.value)} placeholder="2028"/></label>
          {countrySelect("Nationality","nationality")}
          {countrySelect("Country of residence","residence")}
        </div>
      </fieldset>
      <fieldset className="profile-section">
        <legend>Opportunity preferences</legend>
        <div className="fields">
          {select("Funding preference","funding",fundingOptions)}
          {select("Preferred location","location",["Anywhere","Domestic","International","Remote"])}
        </div>
      </fieldset>
      <fieldset className="profile-section">
        <legend>Interests</legend>
        <p className="muted">Leave all unchecked to include every category.</p>
        <div className="checks">
          {categories.map(c=><label key={c}><input type="checkbox" checked={draft.interests.includes(c)} onChange={e=>change("interests",e.target.checked?[...draft.interests,c]:draft.interests.filter(x=>x!==c))}/>{c}</label>)}
        </div>
      </fieldset>
      <div className="actions">
        <button type="submit">Save profile</button>
        <button className="secondary" type="button" onClick={()=>{setEdit(false);chooseView("explore");}}>Explore without profile</button>
      </div>
    </form>
  </section>:<section className="opportunity-feed" aria-label={asking?"Ask Rove":"Opportunities"}>
    {view==="saved"&&<div className="page-intro">
      <h1 id="feed-heading">Application tracker</h1>
      <p>Track your applications from saved to decision. Progress stays in this browser.</p>
    </div>}
    <div className={view==="saved"?"feed-title saved-controls":"feed-title"}>
      {view!=="saved"&&!asking&&<div>
        <h2 id="feed-heading" className="sr-only">Explore opportunities</h2>
        {view==="closing"&&<p className="muted">Open applications due within seven days.</p>}
        {view==="new"&&<p className="muted">Listings first discovered in the last seven days.</p>}
        {view==="for-you"&&<p className="muted">Ranked for your academic profile.</p>}
      </div>}
    </div>
    {view!=="saved"&&!asking&&<nav className="feed-nav" hidden={asking} aria-label="Feed views">
      {views.filter(([id])=>id!=="saved").map(([id,label])=><button key={id} type="button" aria-pressed={view===id} disabled={id==="for-you"&&!profile} onClick={()=>chooseView(id)}>{label}</button>)}
    </nav>}
    {view==="saved"&&<div className="tracker-filters" aria-label="Application stages">{["",...applicationStages].map(stage=><button type="button" key={stage} className="secondary" aria-pressed={stageFilter===stage} onClick={()=>setStageFilter(stage)}>{stage||"All"} ({saved.filter(id=>!stage||tracker[id]===stage).length})</button>)}</div>}
    {view!=="saved"&&<div className="tools">
      <button type="button" className="text-button" aria-pressed={!asking} onClick={()=>setAsking(false)}>Directory</button>
      <button type="button" className="text-button" aria-pressed={asking} onClick={()=>{setCategory("");setQuery("");setSearch("");setAsking(true);}}>Ask Rove</button>
      {!asking&&<button type="button" className="text-button layout" onClick={()=>setCompact(!compact)}>{compact?"Grid view":"List view"}</button>}
    </div>}
    {asking?<Ask category=""/>:<>
    <form className="toolbar" onSubmit={e=>{e.preventDefault();setQuery(search.trim());}}><input aria-label="Search opportunities" placeholder="Search opportunities, organisations, keywords…" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter by category" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select><button type="submit">Search</button></form>
    <div className="result-line"><span aria-live="polite">{loading&&!visibleItems.length?"Loading…":visibleItems.length+" opportunities"+(more?" loaded":"")}{query?" for “"+query+"”":""}</span>{(query||category)&&<button type="button" className="text-button" onClick={()=>{setSearch("");setQuery("");setCategory("");}}>Clear filters</button>}</div>
    {error&&<p role="alert">{error} <button className="text-button" onClick={()=>setRetry(x=>x+1)}>Retry</button></p>}{!loading&&!visibleItems.length&&!error&&<div className={view==="saved"?"empty saved-empty":"empty"}>
      <h3>{view==="saved"&&!saved.length?"No saved opportunities yet":view==="new"?"No newly discovered opportunities":view==="closing"?"No approaching deadlines":"No matching opportunities"}</h3>
      <p>{view==="saved"&&!saved.length?"Use the bookmark button on a listing to save it here.":view==="new"?"Older listings without a recorded discovery date are excluded.":view==="saved"?"Try changing your search or filters.":"Try Explore all or adjust your filters."}</p>
      {view==="saved"&&!saved.length&&<button type="button" onClick={openDiscover}>Discover opportunities</button>}
    </div>}
    <div className={compact?"cards compact":"cards"}>{visibleItems.map(o=>{const date:string=formatDeadline(o);const remaining=deadlineCountdown(o,clock);const freshness=sourceFreshness(o,clock);return <article className="opportunity-card" key={o.id}>
      <div className="card-top"><p className="category">{o.category}</p><button type="button" className="bookmark" aria-pressed={saved.includes(o.id)} aria-label={(stageFor(o.id)&&stageFor(o.id)!=="Saved"?"Manage application ":saved.includes(o.id)?"Unsave ":"Save ")+o.title} onClick={()=>stageFor(o.id)&&stageFor(o.id)!=="Saved"?setDetail(o):toggleSaved(o.id)}>{stageFor(o.id)||"Save"}</button></div>
      <div className="card-heading">
        <h3><button className="card-open" aria-haspopup="dialog" onClick={()=>setDetail(o)}>{o.title}</button></h3>
        <div className="org">{o.organisation}</div>
      </div>
      <div className="card-timing">
        <div className="card-deadline">
          <span className="card-deadline-label">Deadline</span>
          {remaining&&<span className={"countdown"+(remaining.urgent?" urgent":"")} title={remaining.label} aria-label={remaining.label}>{remaining.label.replace(/^Upcoming · /,"").replace(/ · status unconfirmed$/,"").replace("Date passed · source time unconfirmed","Date passed")}</span>}
          <p className="card-date" title={date}>{date==="Not specified"?"Not confirmed":date.replace(/\b(January|February|March|April|June|July|August|September|October|November|December)\b/g,month=>month.slice(0,3))}</p>
        </div>
        <div className="card-source">
          <a href={o.source_url} target="_blank" rel="noopener noreferrer" aria-label={"Official source for "+o.title} title={freshness.host}>Official source</a>
          <span className={freshness.stale?"source-stale":""} title={freshness.checkedDate||"No recorded source check"}>{freshness.label}</span>
        </div>
        {freshness.status!=="Reported open"&&<span className="source-status">{freshness.status}</span>}
      </div>
    </article>})}</div>
    <dialog ref={dialog} aria-labelledby="detail-title" onClose={()=>setDetail(null)} onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
      {detail&&<div className="detail-content">
        <button className="secondary close-detail" onClick={()=>dialog.current?.close()} autoFocus>Close</button>
        <p className="category">{detail.category}</p><h2 id="detail-title">{detail.title}</h2>
        <p>{detail.organisation}</p><p className="muted">{detail.location_label||(detail.country?countryName(detail.country):"Location unspecified")}</p>
        {!all&&profile&&<p className="muted">{detail.matched_criteria>0?`${detail.matched_criteria} stated profile criteria match`:detail.relevance>0?"Relevant to your preferences":"Eligibility details unconfirmed"}{detail.unknown_criteria>0?` · ${detail.unknown_criteria} profile criteria unspecified`:""} — check full requirements.</p>}<p>{formatInlineDates(detail.summary)}</p><div className="meta"><span className={"status "+(sourceFreshness(detail,clock).canApply?"open":"unknown")}>{sourceFreshness(detail,clock).status}</span><span>{detail.funding||"Funding unspecified"}</span></div><div className="deadline"><span>Application deadline</span><strong>{formatDeadline(detail,true)}</strong>{countdown(detail)}</div><div className="deadline"><span>Announced</span><strong>{formatDate(detail.announced_date)||"Not confirmed by source"}</strong></div><section className="application-controls"><h3>Your application</h3><label>Progress<select aria-label="Application progress" value={stageFor(detail.id)} onChange={e=>updateStage(detail.id,e.target.value)}><option value="">Not tracked</option>{applicationStages.map(stage=><option key={stage}>{stage}</option>)}</select></label>{calendarEvent(detail,clock)&&<div className="calendar-actions"><a href={calendarLink(detail,"ics")}>Download calendar event</a><a href={calendarLink(detail,"google")} target="_blank" rel="noopener noreferrer">Google Calendar</a></div>}<p className="muted">Progress is saved on this device. Calendar export requires a recently confirmed deadline. Imported events won’t update automatically.</p></section><section><h3>Eligibility</h3><p>{formatInlineDates(detail.eligibility)||"Check eligibility at the official source."}</p><div className="eligibility-breakdown"><h3>Profile match</h3>{!profile&&<p className="muted">Add your academic profile to compare the recorded criteria.</p>}<div className="criteria-list">{detail.eligibility_breakdown?.map(c=><div key={c.key} className="criterion"><div><strong>{c.label}</strong><span>{c.requirement?"Listed: "+c.requirement:"Requirement not confirmed"}</span>{c.profileValue&&<span>Your profile: {c.profileValue}</span>}</div><span className={"criterion-state "+c.state}>{({match:"Matches",conflict:"Does not match",unknown:"Unconfirmed",profile_missing:"Profile needed"} as Record<string,string>)[c.state]}</span></div>)}</div><p className="muted">These are recorded criteria only, not a complete eligibility decision. Check the official requirements.</p></div><div className="source-evidence"><h3>Source</h3>{detail.deadline_evidence&&<blockquote>{detail.deadline_evidence}</blockquote>}<a href={detail.source_url} target="_blank" rel="noopener noreferrer">{sourceFreshness(detail,clock).host||"Official source"}</a><p>{sourceFreshness(detail,clock).label}{sourceFreshness(detail,clock).checkedDate?" · "+sourceFreshness(detail,clock).checkedDate:""}</p>{sourceFreshness(detail,clock).stale&&<p>Last check is over 48 hours old or unknown. Application status may have changed.</p>}<p className="muted">The recorded source check is not a guarantee of an open application or your eligibility. Confirm the deadline and requirements on the original website.</p></div></section><div className="card-actions">{detail.apply_url&&sourceFreshness(detail,clock).canApply&&<a href={detail.apply_url} target="_blank" rel="noopener noreferrer">Apply</a>}<a href={detail.source_url} target="_blank" rel="noopener noreferrer">Official source</a></div>
      </div>}
    </dialog>
    {loading&&<p role="status">Loading opportunities…</p>}{more&&<button disabled={loading} onClick={loadMore}>Load more</button>}</>}</section>}
  <footer>Review eligibility at the official source before applying.</footer></main>;
}


