import pg from "pg";
import {openDb,feed} from "./db.mjs";
import {initDiscovery} from "./discovery.mjs";
import {initSourceReviews} from "./source-review.mjs";

const tables=["sources","opportunities","processed_urls","pending_sources","discovery_queue","source_reviews","search_attempts","extraction_attempts","document_chunks","source_snapshots","crawl_runs","opportunity_history"];
const keys={sources:"host",opportunities:"id",processed_urls:"url",pending_sources:"host",discovery_queue:"url",source_reviews:"host",search_attempts:"day,category",extraction_attempts:"day,url",document_chunks:"id",source_snapshots:"hash",crawl_runs:"started_at",opportunity_history:"id"};
let pool;
export function database(){
 return pool??=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4,idleTimeoutMillis:15000,connectionTimeoutMillis:10000});
}
function insertRows(db,name,rows){
 if(!rows.length)return;
 const cols=db.prepare("PRAGMA table_info("+name+")").all().map(x=>x.name);
 const put=db.prepare("INSERT INTO "+name+" ("+cols+") VALUES ("+cols.map(()=>"?")+")");
 for(const row of rows)put.run(...cols.map(k=>row[k]));
}
export function initialize(db){initDiscovery(db);initSourceReviews(db);return db;}
export async function restore(client,db){
 for(const table of tables){
  if(["opportunity_history","crawl_runs","source_snapshots"].includes(table))continue; // append-only
  insertRows(db,table,(await client.query("SELECT * FROM rove."+table)).rows);
 }
}
function capture(db){
 return Object.fromEntries(tables.map(t=>[t,db.prepare("SELECT * FROM "+t).all()]));
}
async function apply(client,table,rows,before){
 const pk=keys[table].split(",");
 const key=r=>JSON.stringify(pk.map(k=>r[k]));
 const old=new Map(before.map(r=>[key(r),JSON.stringify(r)]));
 const changed=rows.filter(r=>{
  const was=old.get(key(r));old.delete(key(r));return was!==JSON.stringify(r);
 });
 if(changed.length){
  const cols=Object.keys(changed[0]);
  const set=cols.filter(k=>!pk.includes(k)).map(k=>k+"=excluded."+k);
  const action=table==="source_snapshots"?"NOTHING":"UPDATE SET "+set;
  for(let i=0;i<changed.length;i+=200){
   await client.query("INSERT INTO rove."+table+" ("+cols+") SELECT "+cols+" FROM jsonb_populate_recordset(NULL::rove."+table+",$1::jsonb) ON CONFLICT ("+pk+") DO "+action,[JSON.stringify(changed.slice(i,i+200))]);
  }
 }
 if(old.size){
  const removed=[...old.values()].map(x=>JSON.parse(x));
  await client.query("DELETE FROM rove."+table+" t USING jsonb_populate_recordset(NULL::rove."+table+",$1::jsonb) d WHERE "+pk.map(k=>"t."+k+"=d."+k).join(" AND "),[JSON.stringify(removed)]);
 }
}
export async function publish(client,db,initial={},expected=0){
 await client.query("BEGIN");
 try{
  const revision=await client.query("UPDATE rove.revision SET version=version+1 WHERE version=$1 RETURNING version",[expected]);
  if(!revision.rows.length)throw Error("Concurrent write or existing data. Import stopped.");
  if(!Number(expected)){
   for(const table of tables){
    if((await client.query("SELECT 1 FROM rove."+table+" LIMIT 1")).rows.length)throw Error("Existing data in "+table+". Import stopped.");
   }
  }
  const next=capture(db);
  for(const table of tables)await apply(client,table,next[table],initial[table]||[]);
  if(!Number(expected)){
   for(const table of tables){
    const {rows}=await client.query("SELECT count(*) AS n FROM rove."+table);
    if(Number(rows[0].n)!==next[table].length)throw Error("Count mismatch for "+table);
   }
  }
  await client.query("COMMIT");
  return revision.rows[0].version;
 }catch(error){await client.query("ROLLBACK");throw error;}
}

// Workers use an isolated in-memory workspace. Only PostgreSQL persists state.
// A direct session owns the writer lock until all changes have committed.
export async function writer(){
 if(!process.env.DATABASE_URL){
  const db=initialize(openDb());
  return {db,checkpoint:async()=>{},finish:async()=>db.close()};
 }
 const connectionString=process.env.DIRECT_DATABASE_URL||process.env.DATABASE_URL;
 if(new URL(connectionString).hostname.includes("-pooler."))throw Error("Discovery requires a direct PostgreSQL endpoint");
 const client=new pg.Client({connectionString,connectionTimeoutMillis:10000});
 const db=initialize(openDb(":memory:"));
 await client.connect();
 try{
  if(!(await client.query("SELECT pg_try_advisory_lock(671209) AS acquired")).rows[0].acquired)throw Error("Rove worker already running");
  let version=(await client.query("SELECT version FROM rove.revision")).rows[0].version;
  if(!Number(version))throw Error("First import the existing SQLite database with npm run db:import");
  await restore(client,db);
  let initial=capture(db);
  async function checkpoint(){
   version=await publish(client,db,initial,version);
   initial=capture(db);
  }
  return {db,checkpoint,finish:async success=>{
   try{if(success)await checkpoint();}finally{db.close();await client.end();}
  }};
 }catch(error){db.close();await client.end();throw error;}
}

// Keep the public feed's existing matching rules. A revision check guards
// reuse of the in-memory projection across requests and worker updates.
let cache;
export async function readFeed(profile,options){
 if(!process.env.DATABASE_URL){
  const db=openDb();
  try{return feed(db,profile,options);}finally{db.close();}
 }
 const client=database();
 const {rows:[{version}]}=await client.query("SELECT version FROM rove.revision");
 if(!Number(version))throw Error("Database import incomplete");
 if(!cache||cache.version!==version){
  const {rows}=await client.query("SELECT * FROM rove.opportunities WHERE source_valid=1 AND demo=0");
  const db=openDb(":memory:");
  insertRows(db,"opportunities",rows);
  cache?.db.close();
  cache={version,db};
 }
 return feed(cache.db,profile,options);
}
