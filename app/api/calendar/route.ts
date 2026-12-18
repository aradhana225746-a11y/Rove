import { readFeed } from "../../../lib/cloud.mjs";
import { calendarEvent } from "../../../lib/application.mjs";

export async function GET(request:Request){
  const params=new URL(request.url).searchParams;
  const id=params.get("id"), format=params.get("format");
  const headers={"Cache-Control":"no-store"};
  if(!id||!["ics","google"].includes(format||""))return new Response("Invalid request",{status:400,headers});

  try{
    const record=(await readFeed({}, {view:"saved",saved:[id]})).items[0];
    const event=record&&calendarEvent(record);
    if(!event||params.get("expected")!==(record.deadline||record.deadline_date))
      return new Response("This deadline changed or can no longer be confirmed. Refresh Rove and check the official source.",{status:409,headers});
    if(format==="google")return new Response(null,{status:302,headers:{...headers,Location:event.google}});
    return new Response(event.ics,{headers:{...headers,"Content-Type":"text/calendar; charset=utf-8","Content-Disposition":"attachment; filename=rove-"+id+".ics"}});
  }catch{return new Response("Unable to verify this deadline",{status:503,headers});}
}
