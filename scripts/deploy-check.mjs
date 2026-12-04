// Pull deployment gate: exact main commit must have a successful CI push run.
import {readFileSync} from "node:fs";
const repo="aradhana225746-a11y/opportunity-radar";
const token=readFileSync(process.env.HOME+"/.config/opportunity-radar/github-read-token","utf8").trim();
const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"};
async function api(path){
 const response=await fetch("https://api.github.com/repos/"+repo+path,{headers,redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error("GitHub HTTP "+response.status);
 return response.json();
}
try{
 const branch=await api("/branches/main");
 const sha=branch.commit?.sha;
 if(!/^[a-f0-9]{40}$/.test(sha||""))throw Error("Invalid head");
 const result=await api("/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha="+sha+"&per_page=10");
 const latest=result.workflow_runs?.filter(r=>r.head_sha===sha&&r.head_branch==="main"&&r.event==="push").sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];
 if(latest?.status==="completed"&&latest.conclusion==="success")console.log(sha);
 else console.log("pending");
}catch(e){console.error("Deployment gate:",e.message);process.exitCode=1;}
