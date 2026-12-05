import {load} from "cheerio";

export const travelSources=[
 {url:"https://wie.ieee.org/grants-scholarships/travel-grants/",org:"IEEE Women in Engineering",kind:"wie-travel"},
 {url:"https://www.iarcs.org.in/activities/grants.php",org:"ACM India–IARCS",kind:"iarcs-travel"},
 {url:"https://anrfonline.in/ANRF/its",org:"ANRF",kind:"anrf-travel"}
];
const category="Conferences and travel grants";
const months=["January","February","March","April","May","June","July","August","September","October","November","December"];
function nyDeadline(y,m,d){
 // 23:59 New York time: offset from the date's local time, including DST.
 const utc=Date.UTC(y,m,d,23,59);
 const offset=new Intl.DateTimeFormat("en",{timeZone:"America/New_York",timeZoneName:"longOffset"}).formatToParts(new Date(utc)).find(p=>p.type==="timeZoneName")?.value;
 const match=offset?.match(/GMT([+-])(\d{2}):(\d{2})/);
 if(!match)return null;
 return new Date(utc-(match[1]==="+"?1:-1)*(+match[2]*60 + +match[3])*60000).toISOString();
}
export function parseTravelGrant(source,page,now){
 const $=load(page.html);$("script,style,noscript,nav,footer").remove();
 const text=$("body").text().replace(/\s+/g," ");
 const base={category,apply_url:page.url,country:null,remote:0,funding:"Partially funded"};
 if(source.kind==="wie-travel"){
  if(!/Application Deadlines for 20\d{2} Events/i.test(text)||!/11:59 PM New York Time/i.test(text)||!/second year of continuous WIE membership/i.test(text)||!$("a").filter((_,e)=>$(e).text().trim()==="Apply Now").length)return [];
  const year=+text.match(/Application Deadlines for (20\d{2}) Events/i)[1];
  const dates=$("li").map((_,e)=>{
   const m=$(e).text().trim().match(/^(\d{1,2})\s+([A-Za-z]+),\s+(20\d{2})\s*[–-]\s*(.+events)\s*$/i);
   if(!m)return null;
   const month=months.indexOf(m[2]);if(month<0||+m[3]<year-1||+m[3]>year||+m[1]<1||+m[1]>31)return null;
   const d=nyDeadline(+m[3],month,+m[1]);if(!d)return null;
   return {d,event:m[4].trim()};
  }).get().filter(x=>x&&x.d>=now).sort((a,b)=>a.d.localeCompare(b.d));
  const next=dates[0];if(!next)return [];
  return [{...base,title:"IEEE WIE Travel Grant",cycle:year+" "+next.event,deadline:next.d,status:"unknown",eligibility:"Current IEEE WIE membership, at least in the second year of continuous WIE membership, and qualifying conference acceptance or event invitation. One grant per 12 months; check event exclusions.",summary:"Travel reimbursement for eligible in-person IEEE events. Next published deadline covers "+next.event+" ("+year+"). Confirm application availability on the official page."}];
 }
 if(source.kind==="iarcs-travel"){
  if(!/ACM\s*India.IARCS travel grants/i.test(text)||!/academic institution based in India/i.test(text)||!/Please submit your application using/i.test(text))return [];
  return [{...base,title:"ACM India–IARCS Travel Grants",cycle:"Ongoing programme",deadline:null,deadline_label:"No fixed deadline published",status:"unknown",fields:["Computer Science"],residences:["IN"],eligibility:"Students or faculty affiliated with an academic institution in India, presenting original computing research at an international conference outside India. Graduate students receive preference; not an undergraduate exclusion.",summary:"Partial conference travel support, normally up to ₹60,000 and at most ₹1,00,000 according to the official guidelines. Check the current application form."}];
 }
 if(source.kind==="anrf-travel"){
  if(!/International Travel Support\s*\(ITS\)\s*Scheme/i.test(text)||!/60\s*[-–]\s*90 days/i.test(text)||!/Bachelor.s degree in professional courses/i.test(text))return [];
  return [{...base,title:"ANRF International Travel Support (ITS)",cycle:"Ongoing programme",deadline:null,deadline_label:"60–90 days before event",status:"open",nationalities:["IN"],residences:["IN"],levels:["Recent graduate","Postgraduate","PhD"],eligibility:"Indian researcher at a recognized Indian academic institution or research laboratory; must already hold a science master's or professional bachelor's degree, plus qualifying event invitation. Further eligibility and prior-funding restrictions apply.",summary:"Reimbursement for qualifying international research travel, with applications accepted in the 60–90 day window before an event. See the official portal for its current dates."}];
 }
 return [];
}
