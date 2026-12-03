import { NextResponse } from "next/server";
import { openDb, feed } from "../../../lib/db.mjs";
export const runtime="nodejs";
export async function POST(request:Request){
  try{
    const raw=await request.text();
    if(raw.length>16000)return NextResponse.json({error:"Request too large"},{status:413});
    const {profile,offset,all,demo}=JSON.parse(raw);
    const db=openDb();
    try{return NextResponse.json(feed(db,profile,{offset,all:all===true,demo:demo===true}),{headers:{"Cache-Control":"no-store"}});}
    finally{db.close();}
  }catch{return NextResponse.json({error:"Unable to load opportunities"},{status:400});}
}

