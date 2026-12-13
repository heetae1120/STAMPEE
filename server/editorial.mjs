import {choice,invalid,text,yes} from './validation.mjs';

export function metadata(input,slug,plain){
 const f=input??{};
 const topic=choice(f.topic??'guide','topic',['guide','reviewer','business','region','category','faq','service','policy','update']);
 const canonical=text(f.canonical,'canonical',100,false);
 // Aliases may only point to permanent, public landing pages.
 if(canonical&&![`/guides/${slug}`,'/how-it-works','/about','/brands','/products','/policies','/faq'].includes(canonical))invalid('canonical');
 const image=choice(f.image||'share','image',['share','stamp']);
 const fields={};
 for(const [key,max] of Object.entries({title:100,description:200,summary:300,target:50})){
   fields[key]=f[key]?plain(f[key],key,max):'';
 }
 if(['region','category'].includes(topic)&&!fields.target)invalid('target');
 return {...fields,canonical,image,topic,index:yes(f.index??false,'index')};
}
