import {pageJSON} from './youtube-public.ts';
import type {CreatorTranscript,TranscriptSegment} from '../../packages/core/src/creator-workflow.ts';
/** Optional logged-out caption reader. Fixed hosts, bounded responses, no cookies or sign-in bypass. */
export async function publicYouTubeTranscript(videoId:string,options:{fetcher?:typeof fetch;signal?:AbortSignal}={}):Promise<CreatorTranscript>{
 if(!/^[\w-]{11}$/.test(videoId))throw Error('Use a valid YouTube video link.');
 const fetcher=options.fetcher||fetch;
 async function get(url:string,max:number){const response=await fetcher(url,{redirect:'manual',signal:AbortSignal.any([AbortSignal.timeout(12000),...(options.signal?[options.signal]:[])]),headers:{'Accept-Language':'en-US,en;q=0.8'}});if(!response.ok)throw Error('Public captions are unavailable on this network. Paste or import a transcript instead.');const reader=response.body?.getReader();if(!reader)throw Error('No public captions were returned.');let size=0,result='';const decoder=new TextDecoder();while(true){const{value,done}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw Error('The public caption response is too large. Import a subtitle file instead.');}result+=decoder.decode(value,{stream:true});}return result+decoder.decode();}
 const html=await get('https://www.youtube.com/watch?v='+videoId+'&hl=en',6000000);const player=pageJSON(html,/(?:var\s+ytInitialPlayerResponse\s*=|window\["ytInitialPlayerResponse"\]\s*=)/);
 // 1. The transcript panel that YouTube's own watch page opens ("Show transcript"), logged out.
 //    Caption-track files increasingly require a browser token, so they are only the fallback.
 let panelNote='';
 try{const t=await panelTranscript(html,videoId,fetcher,options.signal);if(t)return t;panelNote='transcript panel unavailable';}catch(e){panelNote=e instanceof Error?e.message:'transcript panel failed';}
 try{const t=await playerTranscript(html,videoId,fetcher,options.signal);if(t)return t;}catch(e){panelNote+=(panelNote?'; ':'')+(e instanceof Error?e.message:'player captions failed');}
 if(player?.videoDetails?.videoId!==videoId||player?.playabilityStatus?.status&&player.playabilityStatus.status!=='OK')throw Error('The video has no accessible public caption track. Import a transcript instead.');
 const tracks=player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;if(!Array.isArray(tracks)||!tracks.length)throw Error('No public captions were found. Open the video transcript and paste it here, or import SRT, VTT or TXT.');
 const track=tracks.find((t:any)=>t.languageCode==='en'&&t.kind!=='asr')||tracks.find((t:any)=>t.languageCode==='en')||tracks[0];let u:URL;try{u=new URL(track.baseUrl);}catch{throw Error('The public caption track is invalid.');}
 if(u.protocol!=='https:'||!['www.youtube.com','youtube.com'].includes(u.hostname)||u.pathname!=='/api/timedtext'||u.username||u.password)throw Error('The public caption track is not an allowed YouTube source.');u.searchParams.set('fmt','json3');
 let body:any;try{body=JSON.parse(await get(u.href,2000000));}catch{throw Error('Public captions could not be read'+(panelNote?' ('+panelNote+')':'')+'. Paste or import a transcript instead.');}
 if(!Array.isArray(body.events))throw Error('The caption track did not contain readable segments.');
 const segments:TranscriptSegment[]=body.events.filter((e:any)=>Array.isArray(e.segs)&&Number.isFinite(e.tStartMs)).map((e:any)=>({start:e.tStartMs/1000,end:Number.isFinite(e.dDurationMs)?(e.tStartMs+e.dDurationMs)/1000:null,text:e.segs.map((s:any)=>typeof s.utf8==='string'?s.utf8:'').join('').trim()})).filter((s:TranscriptSegment)=>s.text);
 if(!segments.length||segments.length>2000||segments.reduce((n,s)=>n+s.text.length,0)>250000||segments.some(s=>s.start!<0||s.start!>86400||s.text.length>20000||s.end!==null&&s.end<=s.start!))throw Error('The caption track could not be imported safely. Use a subtitle file instead.');
 return {url:'https://www.youtube.com/watch?v='+videoId,segments,coverage:'excerpt',origin:'public',label:'Public captions ('+String(track.languageCode||'unknown').slice(0,20)+')',saved_at:new Date().toISOString()};
}

function walkAll(value:any,visit:(v:any)=>void){const stack=[value];let n=0;while(stack.length&&n++<200000){const v=stack.pop();if(!v||typeof v!=='object')continue;visit(v);for(const c of Array.isArray(v)?v:Object.values(v))if(c&&typeof c==='object')stack.push(c);}}
const runs=(v:any)=>typeof v?.simpleText==='string'?v.simpleText:Array.isArray(v?.runs)?v.runs.map((r:any)=>typeof r?.text==='string'?r.text:'').join(''):'';
/** Reads the public transcript panel with the page's own logged-out client context. Fixed host, bounded size. */
export async function panelTranscript(html:string,videoId:string,fetcher:typeof fetch,signal?:AbortSignal):Promise<CreatorTranscript|null>{
 const initial=pageJSON(html,/(?:var\s+ytInitialData\s*=|window\["ytInitialData"\]\s*=)/),context=pageJSON(html,/"INNERTUBE_CONTEXT"\s*:/);
 let params='';walkAll(initial,v=>{const p=v?.getTranscriptEndpoint?.params;if(!params&&typeof p==='string'&&p.length<=2000)params=p;});
 if(!context)throw Error('no client context');if(!params)throw Error('no transcript panel on this video');
 const r=await fetcher('https://www.youtube.com/youtubei/v1/get_transcript?prettyPrint=false',{method:'POST',redirect:'manual',signal:AbortSignal.any([AbortSignal.timeout(12000),...(signal?[signal]:[])]),headers:{'Content-Type':'application/json',Accept:'application/json','Accept-Language':'en-US,en;q=0.8',Origin:'https://www.youtube.com'},body:JSON.stringify({context,params})});
 if(!r.ok)throw Error('transcript panel HTTP '+r.status);const raw=await r.text();if(raw.length>4000000)throw Error('transcript too large');
 let body:any;try{body=JSON.parse(raw);}catch{throw Error('transcript panel unreadable');}
 const segments:TranscriptSegment[]=[];let language='';
 walkAll(body,v=>{const sel=v?.transcriptFooterRenderer?.languageMenu?.sortFilterSubMenuRenderer?.subMenuItems;if(!language&&Array.isArray(sel)){const on=sel.find((x:any)=>x?.selected);language=runs({simpleText:on?.title})||'';}});
 const found:any[]=[];walkAll(body,v=>{if(v?.transcriptSegmentRenderer)found.push(v.transcriptSegmentRenderer);});
 found.sort((a,b)=>Number(a.startMs)-Number(b.startMs));
 for(const seg of found){const start=Number(seg.startMs)/1000,end=Number(seg.endMs)/1000,text=runs(seg.snippet).replace(/\s+/g,' ').trim();if(!text||!Number.isFinite(start))continue;segments.push({start,end:Number.isFinite(end)&&end>start?end:null,text});}
 if(!segments.length)throw Error('transcript panel returned no segments');if(segments.length>2000||segments.reduce((n,s)=>n+s.text.length,0)>250000||segments.some(s=>s.start!<0||s.start!>86400||s.text.length>20000))throw Error('transcript too large');
 return {url:'https://www.youtube.com/watch?v='+videoId,segments,coverage:'excerpt',origin:'public',label:'Public transcript'+(language?' ('+language.slice(0,40)+')':''),saved_at:new Date().toISOString()};
}

const entities=(x:string)=>x.replace(/<[^>]*>/g,'').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&(amp|lt|gt|quot|apos|#39);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",'#39':"'"} as Record<string,string>)[k]!).replace(/&amp;/g,'&');
/** Caption track listed for YouTube's mobile client (logged out), read as the plain timed-text XML. */
export async function playerTranscript(html:string,videoId:string,fetcher:typeof fetch,signal?:AbortSignal):Promise<CreatorTranscript|null>{
 const key=html.match(/"INNERTUBE_API_KEY"\s*:\s*"([\w-]{20,80})"/)?.[1];if(!key)throw Error('no client key');
 const timeout=()=>AbortSignal.any([AbortSignal.timeout(12000),...(signal?[signal]:[])]);
 const r=await fetcher('https://www.youtube.com/youtubei/v1/player?key='+key+'&prettyPrint=false',{method:'POST',redirect:'manual',signal:timeout(),headers:{'Content-Type':'application/json','Accept-Language':'en-US,en;q=0.8'},body:JSON.stringify({context:{client:{clientName:'ANDROID',clientVersion:'20.10.38',hl:'en'}},videoId})});
 if(!r.ok)throw Error('player HTTP '+r.status);const raw=await r.text();if(raw.length>3000000)throw Error('player response too large');
 let player:any;try{player=JSON.parse(raw);}catch{throw Error('player response unreadable');}
 if(player?.videoDetails?.videoId&&player.videoDetails.videoId!==videoId)throw Error('player returned another video');
 const tracks=player?.captions?.playerCaptionsTracklistRenderer?.captionTracks;if(!Array.isArray(tracks)||!tracks.length)throw Error('no caption tracks for the mobile client');
 const track=tracks.find((t:any)=>t.languageCode==='en'&&t.kind!=='asr')||tracks.find((t:any)=>t.languageCode==='en')||tracks[0];
 let u:URL;try{u=new URL(track.baseUrl);}catch{throw Error('invalid caption track');}
 if(u.protocol!=='https:'||!['www.youtube.com','youtube.com'].includes(u.hostname)||u.pathname!=='/api/timedtext'||u.username||u.password)throw Error('caption track host not allowed');u.searchParams.delete('fmt');
 const x=await fetcher(u.href,{redirect:'manual',signal:timeout(),headers:{'Accept-Language':'en-US,en;q=0.8'}});if(!x.ok)throw Error('timed text HTTP '+x.status);
 const xml=await x.text();if(xml.length>3000000)throw Error('timed text too large');
 const segments:TranscriptSegment[]=[];
 for(const m of xml.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)){const start=Number(/start="([\d.]+)"/.exec(m[1]!)?.[1]),dur=Number(/dur="([\d.]+)"/.exec(m[1]!)?.[1]);const text=entities(entities(m[2]!)).replace(/\s+/g,' ').trim();if(!text||!Number.isFinite(start))continue;segments.push({start:Math.round(start*1000)/1000,end:Number.isFinite(dur)&&dur>0?Math.round((start+dur)*1000)/1000:null,text});}
 if(!segments.length)throw Error('timed text was empty');
 if(segments.length>2000||segments.reduce((n,s)=>n+s.text.length,0)>250000||segments.some(s=>s.start!>86400||s.text.length>20000))throw Error('transcript too large');
 for(let i=1;i<segments.length;i++)if(segments[i]!.start!<segments[i-1]!.start!)throw Error('timed text out of order');
 return {url:'https://www.youtube.com/watch?v='+videoId,segments,coverage:'excerpt',origin:'public',label:'Public captions ('+String(track.languageCode||'unknown').slice(0,20)+(track.kind==='asr'?', auto-generated':'')+')',saved_at:new Date().toISOString()};
}
