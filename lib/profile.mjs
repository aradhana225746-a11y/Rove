export const categories = ["Research internships","Industry internships","Early-career programmes","Scholarships","Fellowships","Summer and winter schools","Student exchanges","Open-source programmes","Hackathons and competitions","Research grants","Conferences and travel grants","Entrepreneurship","Training and mentorship","Graduate programmes"];
export const levels = ["School","Undergraduate","Postgraduate","PhD","Recent graduate"];
export const disciplines = ["Computer Science","Engineering","Biological Sciences","Physical Sciences","Mathematics","Medicine","Law","Business","Humanities","Social Sciences","Other"];
export const fundingOptions = ["Any","Fully funded","Paid","Partially funded","Unfunded"];
export const countryCodes="AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
export const countryName=code=>{try{return new Intl.DisplayNames(["en"],{type:"region"}).of(code)||code;}catch{return code;}};
export const emptyProfile = {nationality:"",residence:"",level:"",year:"",field:"",graduation:"",interests:[],funding:"Any",location:"Anywhere"};
export function cleanProfile(input) {
  const p = input && typeof input === "object" ? input : {};
  const str = (v) => typeof v === "string" ? v.trim().slice(0,100) : "";
  const one = (v, opts, fallback="") => opts.includes(v) ? v : fallback;
  return {nationality:one(str(p.nationality).toUpperCase(),countryCodes),residence:one(str(p.residence).toUpperCase(),countryCodes),
    level:one(p.level,levels), year:one(String(p.year ?? ""),["1","2","3","4","5+"]),
    field:one(p.field,disciplines), graduation:/^20[0-9]{2}$/.test(String(p.graduation))?String(p.graduation):"",
    interests:Array.isArray(p.interests)?[...new Set(p.interests.filter(v=>categories.includes(v)))]:[],
    funding:one(p.funding,fundingOptions,"Any"),location:one(p.location,["Anywhere","Domestic","International","Remote"],"Anywhere")};
}


// Topic clues are ranking hints, never mandatory degree requirements.
export function disciplineHints(title){
 const t=String(title||"");const hits=[];
 for(const [field,re] of [
 ["Computer Science",/\b(software|computer science|computing|machine learning|deep learning|artificial intelligence|AI|backend|frontend|full.stack|cybersecurity|data science|IT intern|programming|developer)\b/i],
 ["Engineering",/\b(hardware|robotics|mechanical|electrical|civil|electronics|manufacturing|engineering)\b/i],
 ["Mathematics",/\b(quantitative|quant|mathematics|statistics|mathematical|analytics)\b/i],
 ["Biological Sciences",/\b(biology|biological|biomedical|genomics|bioinformatics|biotech|biochemistry|life sciences)\b/i],
 ["Physical Sciences",/\b(physics|chemistry|materials science|astronomy)\b/i],
 ["Medicine",/\b(clinical|medicine|medical|healthcare|nursing|pharmacy)\b/i],
 ["Law",/\b(legal|law|compliance)\b/i],
 ["Business",/\b(finance|accounting|trader|trading|HR|human resources|marketing|inventory management|operations management|business|management)\b/i],
 ["Humanities",/\b(history|literature|humanities|philosophy|linguistics)\b/i],
 ["Social Sciences",/\b(sociology|economics|psychology|political science|social sciences)\b/i]
 ])if(re.test(t))hits.push(field);
 return hits;
}
