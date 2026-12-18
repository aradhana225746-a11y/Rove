import {ask} from "../../../lib/rag.mjs";
import {categories} from "../../../lib/profile.mjs";
let minute=0,count=0;
export async function POST(req:Request){
 const slot=Math.floor(Date.now()/60000);
 if(slot!==minute){minute=slot;count=0;}
 if(++count>30)return new Response("Please retry in a minute",{status:429});
 const reader=req.body?.getReader();
 if(!reader)return new Response(null,{status:400});
 const chunks:Uint8Array[]=[];
 let n=0;
 while(true){
  const {done,value}=await reader.read();
  if(done)break;
  if((n+=value.byteLength)>2048){await reader.cancel();return new Response(null,{status:413});}
  chunks.push(value);
 }
 let input;
 try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return new Response(null,{status:400});}
 if(typeof input?.query!=="string"||input.query.trim().length<3||input.query.length>240)return new Response(null,{status:400});
 try{
  const result=await ask(input.query.trim(),categories.includes(input.category)?input.category:"");
  return Response.json(result,{headers:{"Cache-Control":"no-store"}});
 }catch{return new Response("Source search unavailable",{status:503});}
}
