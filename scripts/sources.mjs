import {writer} from "../lib/cloud.mjs";
import {initDiscovery,reviewSource} from "../lib/discovery.mjs";
let success=false;
const session=await writer(),{db}=session;try{
 initDiscovery(db);
 const [action="list",host,organisation]=process.argv.slice(2);
 if(action==="list"){console.table(db.prepare("SELECT p.host,count(q.url) AS candidates,coalesce(max(q.priority),0) AS priority,p.first_seen,p.last_seen FROM pending_sources p LEFT JOIN discovery_queue q ON p.host=q.host GROUP BY p.host ORDER BY priority DESC,p.last_seen DESC LIMIT 100").all());}
 else if(action==="approve"||action==="reject"){if(!host||!organisation)throw Error("Usage: npm run sources -- "+action+" exact.host 'Organisation name'");reviewSource(db,host,organisation,action==="approve");console.log("Source review saved:",host,action);}
 else throw Error("Unknown action. Use list, approve, reject.");
 success=true;
}finally{await session.finish(success);}

