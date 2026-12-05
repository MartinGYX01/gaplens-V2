import type {SocialStudy} from '@gaplens/types';
import {isSocialStudy} from '../../packages/core/src/social-study.ts';
import {validCreatorTranscript,type CreatorTranscript} from '../../packages/core/src/creator-workflow.ts';
/** Fixed-purpose authenticated fallback. No browser credentials or arbitrary targets are accepted. */
export async function collectRelayYouTube(id:string,endpoint:string,token:string,options:{fetcher?:typeof fetch;signal?:AbortSignal}={}):Promise<SocialStudy>{
 if(!/^[\w-]{11}$/.test(id)||!token||token.length>200)throw Error('Invalid public reader configuration.');
 const url=new URL(endpoint);if(url.protocol!=='https:'||!url.hostname.endsWith('.trycloudflare.com')||url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Invalid public reader endpoint.');
 const response=await(options.fetcher||fetch)(url.origin+'/v1/youtube/comments',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},signal:AbortSignal.any([AbortSignal.timeout(31000),...(options.signal?[options.signal]:[])]),body:JSON.stringify({video_id:id})});
 if(!response.ok){await response.body?.cancel();throw Error('The demo-device public reader returned HTTP '+response.status+'.');}
 const reader=response.body?.getReader();if(!reader)throw Error('The public reader returned no data.');let bytes=0,raw='';const decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>1000000){await reader.cancel();throw Error('The public reader response was too large.');}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
 let result:unknown;try{result=JSON.parse(raw);}catch{throw Error('The public reader returned unreadable data.');}if(!isSocialStudy(result)||result.post.platform!=='YouTube'||result.post.url!=='https://www.youtube.com/watch?v='+id||result.records.some(r=>!r.id.startsWith(id+':')))throw Error('The public reader returned mismatched video evidence.');return result;
}

/** Same fixed-purpose reader, transcript route: public caption tracks only, validated before use. */
export async function transcriptRelayYouTube(id:string,endpoint:string,token:string,options:{fetcher?:typeof fetch;signal?:AbortSignal}={}):Promise<CreatorTranscript>{
 if(!/^[\w-]{11}$/.test(id)||!token||token.length>200)throw Error('Invalid public reader configuration.');
 const url=new URL(endpoint);if(url.protocol!=='https:'||!url.hostname.endsWith('.trycloudflare.com')||url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Invalid public reader endpoint.');
 const response=await(options.fetcher||fetch)(url.origin+'/v1/youtube/transcript',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},signal:AbortSignal.any([AbortSignal.timeout(31000),...(options.signal?[options.signal]:[])]),body:JSON.stringify({video_id:id})});
 if(!response.ok){await response.body?.cancel();throw Error('The demo-device caption reader returned HTTP '+response.status+'.');}
 const text=await response.text();if(text.length>3000000)throw Error('The caption response was too large.');
 let result:unknown;try{result=JSON.parse(text);}catch{throw Error('The caption reader returned unreadable data.');}
 if(!validCreatorTranscript(result)||result.url!=='https://www.youtube.com/watch?v='+id||result.origin!=='public'||result.coverage!=='excerpt')throw Error('The caption reader returned mismatched captions.');
 return result;
}
