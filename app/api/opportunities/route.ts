import { NextResponse } from "next/server";
import { readFeed } from "../../../lib/cloud.mjs";
export const runtime="nodejs";
export async function POST(request:Request){
  try{
    if(Number(request.headers.get("content-length"))>16000)return NextResponse.json({error:"Request too large"},{status:413});
    const reader=request.body?.getReader();
    if(!reader)return NextResponse.json({error:"Missing request body"},{status:400});
    const chunks:Uint8Array[]=[];let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();return NextResponse.json({error:"Request too large"},{status:413});}chunks.push(value);}
    const raw=Buffer.concat(chunks).toString("utf8");
    const {profile,offset,all,view,query,category,saved}=JSON.parse(raw);

    try{return NextResponse.json(await readFeed(profile,{offset,all:all===true,view,query,category,saved}),{headers:{"Cache-Control":"no-store"}});}
    catch{return NextResponse.json({error:"Database unavailable"},{status:503});}
  }catch{return NextResponse.json({error:"Unable to load opportunities"},{status:400});}
}

