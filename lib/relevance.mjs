// Ranking hints only: never infer eligibility or source legitimacy from keywords.
const academic=/\b(?:scholarships?|internships?|interns?|fellowships?|students?|undergraduates?|postgraduates?|graduates?|universit(?:y|ies)|research|academic|academia|hackathons?|grants?|mentorship|apprenticeships?|summer school|winter school|exchange programme|exchange program|open source|student challenge|bursaries|bursary|traineeships?|residenc(?:y|ies)|competitions?|conferences?|training|accelerator|innovation cup)\b/i;
const clearlyUnrelated=/\b(?:surf advisory|surf warning|high surf|rip current warning|wave forecast|surf forecast|watercraft racing|jet ski racing|crypto airdrop|token airdrop|crypto trading|token trading|crypto bonus|token bonus|cryptocurrency price|crypto price|casino bonus|sports betting)\b/i;
function words(value){return String(value||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();}
export function leadPriority({url,title,origin}={}){
 if(origin==="corners-lead")return 3;
 let slug="";try{slug=decodeURIComponent(new URL(url).pathname);}catch{}
 const text=words(String(title||"")+" "+slug);
 if(academic.test(text))return 2;
 if(clearlyUnrelated.test(text))return 0;
 return 1;
}
