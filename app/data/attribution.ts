// The browser and the server independently project input onto this finite vocabulary.
const approved:Record<string,string[]>={
 utm_source:['google','naver','kakao','meta','instagram','facebook','newsletter','partner'],
 utm_medium:['organic','referral','email','social','cpc','display','paid_social'],
 utm_campaign:['launch','beta','reviewer','brand','spring','summer','autumn','winter'],
 utm_content:['hero','banner','button','text','video','map'],
 utm_term:['blog','instagram','cafe','beauty','restaurant','delivery','visit'],
 referrer:['www.google.com','www.naver.com','m.search.naver.com','search.naver.com','www.instagram.com'],
 landing:['home','about','brands','experiences','campaign','products','explore','guides','faq','how-it-works','signup','category','region']
};
export function attribution(input:Record<string,unknown>={}){
 return Object.fromEntries(Object.entries(approved).flatMap(([k,values])=>{
   const v=input?.[k];
   return typeof v==='string'&&v.length<=32&&values.includes(v)?[[k,v]]:[];
 })) as Record<string,string>;
}
