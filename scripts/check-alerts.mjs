import {fetchAlertFeed,validAlertFeed} from "../lib/alerts.mjs";
const feeds=[...new Set(String(process.env.RADAR_ALERT_FEEDS||"").split(",").map(s=>s.trim()).filter(Boolean))].slice(0,25);
let ok=0,errors=0,links=0;
for(const url of feeds){try{if(!validAlertFeed(url))throw Error("Invalid address");const results=await fetchAlertFeed(url);ok++;links+=results.length;}catch{errors++;}}
console.log(JSON.stringify({configured:feeds.length,reachable:ok,publicLinks:links,errors}));
if(!feeds.length||errors)process.exitCode=1;
