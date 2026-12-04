"use client";
import { useEffect,useRef,useState } from "react";
import {formatDate,formatDeadline,formatInlineDates} from "../lib/dates.mjs";
import { categories, levels, disciplines, fundingOptions, emptyProfile, cleanProfile, countryCodes, countryName } from "../lib/profile.mjs";
type View="for-you"|"explore"|"closing"|"new"|"saved";
type Profile=ReturnType<typeof cleanProfile>;
type Opportunity={id:string;title:string;organisation:string;category:string;cycle:string;country:string|null;location_label:string|null;funding:string|null;deadline:string|null;deadline_label:string|null;deadline_date:string|null;first_seen:string|null;announced_date:string|null;apply_url:string|null;source_url:string;last_checked:string;status:string;eligibility:string|null;summary:string|null;matched_criteria:number;unknown_criteria:number;relevance:number};
const KEY="opportunity-radar.profile.v1",SAVED_KEY="opportunity-radar.saved.v1";
const views:[View,string][]=[["for-you","For you"],["explore","Explore all"],["closing","Closing soon"],["new","Newly added"],["saved","Saved"]];
const countries=countryCodes.map(code=>({code,name:countryName(code)})).sort((a,b)=>a.name.localeCompare(b.name));
export default function Home(){
  const [ready,setReady]=useState(false),[profile,setProfile]=useState<Profile|null>(null),[draft,setDraft]=useState<Profile>(emptyProfile),[edit,setEdit]=useState(false),[view,setView]=useState<View>("for-you"),[demo,setDemo]=useState(false),[items,setItems]=useState<Opportunity[]>([]),[more,setMore]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(""),[storageError,setStorageError]=useState("");
  const [saved,setSaved]=useState<string[]>([]),[search,setSearch]=useState(""),[query,setQuery]=useState(""),[category,setCategory]=useState(""),[retry,setRetry]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const [detail,setDetail]=useState<Opportunity|null>(null);
  useEffect(()=>{if(detail)dialog.current?.showModal();},[detail]);
  const active=useRef<AbortController|null>(null),offset=useRef(0);
  const all=view==="explore"||view==="saved"||!profile;
  useEffect(()=>{try{const value=localStorage.getItem(KEY);if(value){const p=cleanProfile(JSON.parse(value));setProfile(p);setDraft(p);}else{setEdit(true);setView("explore");}const bookmarks=JSON.parse(localStorage.getItem(SAVED_KEY)||"[]");if(Array.isArray(bookmarks))setSaved([...new Set<string>(bookmarks.filter((x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)))].slice(0,200));}catch{setEdit(true);setView("explore");}setReady(true);},[]);
  const savedFilter=view==="saved"?JSON.stringify(saved):"[]";
  const requestKey=JSON.stringify({profile,view,query,category,demo,savedFilter,retry,edit,ready});
  async function fetchPage(reset:boolean,controller:AbortController){
    setLoading(true);setError("");
    try{const r=await fetch("/api/opportunities",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({profile,all,view,demo,query,category,saved:JSON.parse(savedFilter),offset:reset?0:offset.current}),signal:controller.signal});if(!r.ok)throw Error();const d=await r.json();if(controller.signal.aborted)return;offset.current=(reset?0:offset.current)+d.items.length;setItems(old=>reset?d.items:[...old,...d.items.filter((x:Opportunity)=>!old.some(o=>o.id===x.id))]);setMore(d.hasMore);}catch{if(!controller.signal.aborted)setError("Unable to load opportunities.");}finally{if(!controller.signal.aborted)setLoading(false);}
  }
  useEffect(()=>{active.current?.abort();if(!ready||edit)return;const controller=new AbortController();active.current=controller;offset.current=0;setItems([]);setMore(false);void fetchPage(true,controller);return ()=>controller.abort();},[requestKey]);
  function chooseView(v:View){setView(v);setSearch("");setQuery("");setCategory("");}
  function toggleSaved(id:string){const next=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];if(next.length>200){setStorageError("Maximum 200 saved opportunities.");return;}setSaved(next);try{localStorage.setItem(SAVED_KEY,JSON.stringify(next));setStorageError("");}catch{setStorageError("Bookmarks cannot be saved in this browser.");}}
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

  if(!ready)return <main>Loading…</main>;
  return <main>
    <header className="site-header">
      <nav className="primary-nav" aria-label="Main navigation">
        <button type="button" aria-current={!edit&&view!=="saved"?"page":undefined} onClick={openDiscover}>Discover</button>
        <button type="button" aria-current={!edit&&view==="saved"?"page":undefined} onClick={openSaved}>Saved{saved.length>0?` (${saved.length})`:""}</button>
        <button type="button" aria-current={edit?"page":undefined} onClick={openProfile}>Profile</button>
      </nav>
    </header>
    {!edit&&view!=="saved"&&<div className="hero">
      <div className="hero-copy">
        <h1>Find your next <em>opportunity</em></h1>
        <p>Explore scholarships, internships and programs{profile?" matched to your profile":" from official sources"}.</p>
      </div>
    </div>}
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
  </section>:<section aria-labelledby="feed-heading">
    {view==="saved"&&<div className="page-intro">
      <h1 id="feed-heading">Saved opportunities</h1>
      <p>Revisit listings you’ve bookmarked and check their application deadlines.</p>
    </div>}
    <div className={view==="saved"?"feed-title saved-controls":"feed-title"}>
      {view!=="saved"&&<div>
        <h2 id="feed-heading">Explore opportunities</h2>
        {view==="closing"&&<p className="muted">Open applications due within seven days.</p>}
        {view==="new"&&<p className="muted">Listings first discovered in the last seven days.</p>}
        {view==="for-you"&&<p className="muted">Ranked for your academic profile.</p>}
      </div>}
      <label className="demo"><input type="checkbox" checked={demo} onChange={e=>setDemo(e.target.checked)}/> Demo data</label>
    </div>
    {view!=="saved"&&<nav className="feed-nav" aria-label="Feed views">
      {views.filter(([id])=>id!=="saved").map(([id,label])=><button key={id} type="button" aria-pressed={view===id} disabled={id==="for-you"&&!profile} onClick={()=>chooseView(id)}>{label}</button>)}
    </nav>}
    <form className="toolbar" onSubmit={e=>{e.preventDefault();setQuery(search.trim());}}><input aria-label="Search opportunities" placeholder="Search opportunities, organisations, keywords…" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter by category" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select><button type="submit">Search</button></form>
    <div className="result-line"><span aria-live="polite">{loading&&!items.length?"Loading…":items.length+" opportunities"+(more?" loaded":"")}{query?" for “"+query+"”":""}</span>{(query||category)&&<button type="button" className="text-button" onClick={()=>{setSearch("");setQuery("");setCategory("");}}>Clear filters</button>}</div>
    {demo&&<p className="muted">Demo listings are synthetic examples.</p>}
    {error&&<p role="alert">{error} <button className="text-button" onClick={()=>setRetry(x=>x+1)}>Retry</button></p>}{!loading&&!items.length&&!error&&<div className={view==="saved"?"empty saved-empty":"empty"}>
      <h3>{view==="saved"&&!saved.length?"No saved opportunities yet":view==="new"?"No newly discovered opportunities":view==="closing"?"No approaching deadlines":"No matching opportunities"}</h3>
      <p>{view==="saved"&&!saved.length?"Use the bookmark button on a listing to save it here.":view==="new"?"Older listings without a recorded discovery date are excluded.":view==="saved"?"Try changing your search or filters.":"Try Explore all or adjust your filters."}</p>
      {view==="saved"&&!saved.length&&<button type="button" onClick={openDiscover}>Discover opportunities</button>}
    </div>}
    <div className="cards">{items.map(o=><article className="opportunity-card" key={o.id}>
      <div className="card-top"><p className="category">{o.category}</p><button type="button" className="bookmark" aria-pressed={saved.includes(o.id)} aria-label={(saved.includes(o.id)?"Unsave ":"Save ")+o.title} onClick={()=>toggleSaved(o.id)}>{saved.includes(o.id)?"Saved":"Save"}</button></div>
      <h3><button className="card-open" aria-haspopup="dialog" onClick={()=>setDetail(o)}>{o.title}</button></h3>
      <div className="org">{o.organisation}</div>
      <p className="card-date">Deadline · {formatDeadline(o)}</p>
      <p className="card-announcement">Announced · {formatDate(o.announced_date)||"Not confirmed"}</p>
    </article>)}</div>
    <dialog ref={dialog} aria-labelledby="detail-title" onClose={()=>setDetail(null)} onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
      {detail&&<div className="detail-content">
        <button className="secondary close-detail" onClick={()=>dialog.current?.close()} autoFocus>Close</button>
        <p className="category">{detail.category}</p><h2 id="detail-title">{detail.title}</h2>
        <p>{detail.organisation}</p><p className="muted">{detail.location_label||(detail.country?countryName(detail.country):"Location unspecified")}</p>
        {!all&&profile&&<p className="muted">{detail.matched_criteria>0?`${detail.matched_criteria} stated profile criteria match`:detail.relevance>0?"Relevant to your preferences":"Eligibility details unconfirmed"}{detail.unknown_criteria>0?` · ${detail.unknown_criteria} profile criteria unspecified`:""} — check full requirements.</p>}<p>{formatInlineDates(detail.summary)}</p><div className="meta"><span className={"status "+detail.status}>{detail.status==="unknown"?"Unconfirmed":detail.status}</span><span>{detail.funding||"Funding unspecified"}</span></div><div className="deadline"><span>Application deadline</span><strong>{formatDeadline(detail,true)}</strong></div><div className="deadline"><span>Announced</span><strong>{formatDate(detail.announced_date)||"Not confirmed by source"}</strong></div><section><h3>Eligibility</h3><p>{formatInlineDates(detail.eligibility)||"Check eligibility at the official source."}</p><p className="muted">Source checked: {formatDate(detail.last_checked)||"Unknown"}{detail.first_seen?" · Discovered "+formatDate(detail.first_seen):""}</p></section>{!demo&&<div className="card-actions">{detail.apply_url&&detail.status==="open"&&<a href={detail.apply_url} target="_blank" rel="noopener noreferrer">Apply</a>}<a href={detail.source_url} target="_blank" rel="noopener noreferrer">Official source ↗</a></div>}
      </div>}
    </dialog>
    {loading&&<p role="status">Loading opportunities…</p>}{more&&<button disabled={loading} onClick={loadMore}>Load more</button>}</section>}
  <footer>Review eligibility at the official source before applying.</footer></main>;
}

