import {Resolver} from "node:dns/promises";
import {request as httpsRequest} from "node:https";
import {isIP} from "node:net";
import {Transform,Writable,PassThrough} from "node:stream";
import {pipeline} from "node:stream/promises";
import {createGunzip,createInflate,createBrotliDecompress} from "node:zlib";
import {validSource} from "./source.mjs";

// Deliberately IPv4-only: reject local, special-purpose and non-routable addresses.
export function publicIPv4(ip){
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split(".").map(Number);
 return !(a===0||a===10||a===127||a>=224||
 (a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||
 (a===192&&(b===168||(b===0&&(c===0||c===2))||(b===88&&c===99)))||
 (a===198&&(b===18||b===19||(b===51&&c===100)))||(a===203&&b===0&&c===113)||
 ip==="168.63.129.16");
}
export async function resolvePublicIPv4(host,resolve){
 if(!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host))throw Error("Invalid public hostname");
 const addresses=await (resolve||((name)=>new Resolver({timeout:3000,tries:1}).resolve4(name)))(host);
 if(!addresses.length||addresses.some(ip=>!publicIPv4(ip)))throw Error("Non-public DNS answer");
 return addresses[0];
}
async function getPinned(url,ip,maxBytes){
 return new Promise((resolve,reject)=>{
  const u=new URL(url);
  const req=httpsRequest(u,{agent:false,family:4,servername:u.hostname,signal:AbortSignal.timeout(15000),
   lookup:(_host,opts,cb)=>opts.all?cb(null,[{address:ip,family:4}]):cb(null,ip,4),
   headers:{"User-Agent":"OpportunityRadar/0.1 (public academic opportunity index)","Accept":"text/html,application/xml,text/xml,application/rss+xml,application/atom+xml,text/plain","Accept-Encoding":"identity"}},res=>{
   const status=res.statusCode||0;
   if(status>=300&&status<400){const location=res.headers.location;res.destroy();return resolve({status,location});}
   if(status<200||status>=300){res.destroy();return reject(Error("HTTP "+status));}
   if(Number(res.headers["content-length"])>maxBytes){res.destroy();return reject(Error("Page too large"));}
   const type=String(res.headers["content-type"]||"").toLowerCase();
   if(!/^(?:text\/(?:html|xml|plain)|application\/(?:xhtml\+xml|xml|rss\+xml|atom\+xml))(?:;|$)/.test(type)){res.destroy();return reject(Error("Unsupported content type"));}
   const encoding=String(res.headers["content-encoding"]||"identity").toLowerCase();
   const decoders={identity:()=>new PassThrough(),gzip:createGunzip,deflate:createInflate,br:createBrotliDecompress};
   if(!Object.hasOwn(decoders,encoding)){res.destroy();return reject(Error("Unsupported content encoding"));}
   let wireBytes=0,decodedBytes=0;const chunks=[];
   const limit=new Transform({transform(chunk,_encoding,cb){wireBytes+=chunk.length;cb(wireBytes>maxBytes?Error("Page too large"):null,chunk);}});
   const sink=new Writable({write(chunk,_encoding,cb){decodedBytes+=chunk.length;if(decodedBytes>maxBytes)return cb(Error("Decoded page too large"));chunks.push(chunk);cb();}});
   pipeline(res,limit,decoders[encoding](),sink).then(()=>resolve({status,html:Buffer.concat(chunks).toString("utf8")})).catch(reject);
  });
  req.on("error",reject);req.end();
 });
}
// Resolve and pin a public IP at each hop, preserve TLS hostname validation,
// reject every redirect outside the exact permitted hosts, no cookies or scripts.
export async function readPublicPage(url,hosts,{resolve,get=getPinned,maxBytes=3000000}={}){
 let current=url;
 for(let hop=0;hop<4;hop++){
  if(!validSource(current,hosts))throw Error("Unapproved source");
  const u=new URL(current);
  const ip=await resolvePublicIPv4(u.hostname,resolve);
  const result=await get(current,ip,maxBytes);
  if(result.status>=300&&result.status<400){
   if(!result.location)throw Error("Invalid redirect");
   current=new URL(result.location,current).href;
   continue;
  }
  return {url:current,html:result.html};
 }
 throw Error("Too many redirects");
}
