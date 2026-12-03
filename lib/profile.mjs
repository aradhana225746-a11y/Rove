export const categories = ["Research internships","Industry internships","Early-career programmes","Scholarships","Fellowships","Summer and winter schools","Student exchanges","Open-source programmes","Hackathons and competitions","Research grants","Conferences and travel grants","Entrepreneurship","Training and mentorship","Graduate programmes"];
export const levels = ["School","Undergraduate","Postgraduate","PhD","Recent graduate"];
export const disciplines = ["Computer Science","Engineering","Biological Sciences","Physical Sciences","Mathematics","Medicine","Law","Business","Humanities","Social Sciences","Other"];
export const fundingOptions = ["Any","Fully funded","Paid","Partially funded","Unfunded"];
export const emptyProfile = {nationality:"",residence:"",level:"",year:"",field:"",graduation:"",interests:[],funding:"Any",location:"Anywhere"};
export function cleanProfile(input) {
  const p = input && typeof input === "object" ? input : {};
  const str = (v) => typeof v === "string" ? v.trim().slice(0,100) : "";
  const one = (v, opts, fallback="") => opts.includes(v) ? v : fallback;
  return {nationality:str(p.nationality).toUpperCase(),residence:str(p.residence).toUpperCase(),
    level:one(p.level,levels), year:one(String(p.year ?? ""),["1","2","3","4","5+"]),
    field:one(p.field,disciplines), graduation:/^20[0-9]{2}$/.test(String(p.graduation))?String(p.graduation):"",
    interests:Array.isArray(p.interests)?[...new Set(p.interests.filter(v=>categories.includes(v)))]:[],
    funding:one(p.funding,fundingOptions,"Any"),location:one(p.location,["Anywhere","Domestic","International","Remote"],"Anywhere")};
}

