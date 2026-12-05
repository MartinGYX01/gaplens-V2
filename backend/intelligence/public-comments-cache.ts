import type {SocialStudy} from '@gaplens/types';
import {isSocialStudy} from '../../packages/core/src/social-study.ts';
export interface PublicCommentStore {
 get(key:string,type:'json'):Promise<unknown>;
 put(key:string,value:string,options:{expirationTtl:number}):Promise<void>;
}
const HOUR=3600000,RETENTION=7*24*HOUR;
function cachedStudy(value:unknown,id:string):value is SocialStudy {
 return isSocialStudy(value)&&value.post.platform==='YouTube'&&value.post.url==='https://www.youtube.com/watch?v='+id&&value.records.length>0&&value.records.every(r=>r.id.startsWith(id+':'))&&Date.now()-Date.parse(value.fetched_at)>=0&&Date.now()-Date.parse(value.fetched_at)<RETENTION;
}
export function publicCaptureSnapshot(study:SocialStudy,blocked?:SocialStudy):SocialStudy {
 return {...study,mode:'snapshot',coverage:'Cached public YouTube comments · '+study.records.length+' captured at '+study.fetched_at+'. '+(study.collection?.state==='partial'?'Partial sample; additional comments may remain.':'Hidden or restricted comments are excluded.'),notices:[...(blocked?['A live refresh did not return comments. Your last successful capture is shown instead.']:['Using a recent successful public capture to avoid repeated platform requests.']),...study.notices,...(blocked?.notices.slice(0,1)||[])]};
}
/** Only server-collected public originals enter this store; there is no anonymous write route. */
export async function collectWithPublicCache(id:string,collect:()=>Promise<SocialStudy>,store?:PublicCommentStore):Promise<SocialStudy>{
 let saved:SocialStudy|undefined;
 if(store){try{const value=await store.get('youtube:v2:'+id,'json');if(cachedStudy(value,id))saved=value;}catch{/* Cache outages must not prevent live collection. */}}
 if(saved&&Date.now()-Date.parse(saved.fetched_at)<HOUR)return publicCaptureSnapshot(saved);
 let live:SocialStudy;
 try{live=await collect();}catch(error){if(saved)return publicCaptureSnapshot(saved);throw error;}
 if(live.records.length){if(store&&cachedStudy(live,id)){try{await store.put('youtube:v2:'+id,JSON.stringify(live),{expirationTtl:RETENTION/1000});}catch{/* Originals still reach the user when storage is unavailable. */}}return live;}
 return saved?publicCaptureSnapshot(saved,live):live;
}
