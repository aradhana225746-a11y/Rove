import {existsSync,readFileSync} from "node:fs";
import {backup,DatabaseSync} from "node:sqlite";
import pg from "pg";
import {openDb} from "../lib/db.mjs";
import {initialize,publish} from "../lib/cloud.mjs";
const path=process.env.RADAR_DB||"./data/radar.sqlite";
const connectionString=process.env.DIRECT_DATABASE_URL||process.env.DATABASE_URL;
if(!connectionString||!existsSync(path))throw Error("Supply the direct database URL and existing RADAR_DB");
if(new URL(connectionString).hostname.includes("-pooler."))throw Error("Import needs the direct endpoint");
const source=new DatabaseSync(path,{readOnly:true});
const snapshot=path+".backup-"+Date.now();
await backup(source,snapshot);source.close();
const db=initialize(openDb(snapshot));
const client=new pg.Client({connectionString});
try{
 if(db.prepare("PRAGMA integrity_check").get().integrity_check!=="ok")throw Error("Invalid SQLite backup");
 await client.connect();
 await client.query(readFileSync(new URL("../lib/cloud.sql",import.meta.url),"utf8"));
 await publish(client,db);
 console.log("Imported",db.prepare("SELECT count(*) n FROM opportunities").get().n,"opportunities. All table counts verified. Backup:",snapshot);
}finally{await client.end();db.close();}
