import type {SocialStudy} from '@gaplens/types';
import {rankByUsefulness} from '../../packages/core/src/comment-triage.ts';

const WATCH='https://www.youtube.com/watch?v=';
const NEXT='https://www.youtube.com/youtubei/v1/next?prettyPrint=false';
const text=(v:any):string=>typeof v==='string'?v:typeof v?.simpleText==='string'?v.simpleText:Array.isArray(v?.runs)?v.runs.map((r:any)=>typeof r.text==='string'?r.text:'').join(''):'';
function walk(value:any,visit:(v:any)=>void){const stack=[value];let count=0;while(stack.length&&count++<100000){const v=stack.pop();if(!v||typeof v!=='object')continue;visit(v);const children=Array.isArray(v)?v:Object.values(v);for(let i=children.length-1;i>=0;i--)if(children[i]&&typeof children[i]==='object')stack.push(children[i]);}}
/** Decode only JSON literals from the public page. Never evaluate page scripts. */
export function pageJSON(html:string,pattern:RegExp){const m=pattern.exec(html);if(!m)return undefined;let start=m.index+m[0].length;while(/\s/.test(html[start]||''))start++;if(html[start]!=='{')return undefined;let depth=0,quoted=false,escaped=false;for(let i=start;i<html.length;i++){const c=html[i];if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;}else{if(c==='"')quoted=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0){try{return JSON.parse(html.slice(start,i+1));}catch{return undefined;}}}}return undefined;}
const token=(v:any)=>{const t=v?.continuationEndpoint?.continuationCommand?.token||v?.button?.buttonRenderer?.command?.continuationCommand?.token;return typeof t==='string'&&t.length<=20000?t:'';};
function commentItems(data:any){const items:any[]=[];for(const endpoint of [...(data?.onResponseReceivedEndpoints||[]),...(data?.onResponseReceivedActions||[])]){const c=endpoint.reloadContinuationItemsCommand||endpoint.appendContinuationItemsAction;if(c&&(!c.targetId||c.targetId==='comments-section'||c.targetId.startsWith('comment-replies-item-'))&&Array.isArray(c.continuationItems))items.push(...c.continuationItems);}return items;}
export function parsePublicCommentPage(data:any,videoId:string,parent=''){
 const items=commentItems(data),allowed=new Set<string>(),legacy:any[]=[],replies:{token:string;parent:string}[]=[];let next='';
 for(const item of items){if(item.continuationItemRenderer){next=token(item.continuationItemRenderer)||next;continue;}
  walk(item,v=>{const c=v.commentRenderer;if(c){allowed.add(c.commentId);legacy.push(c);}const m=v.commentViewModel;if(m?.commentId)allowed.add(m.commentId);});
  const thread=item.commentThreadRenderer;if(thread?.replies){let parentId='';walk(thread.comment||thread.commentViewModel,v=>{parentId=v.commentRenderer?.commentId||v.commentViewModel?.commentId||parentId;});walk(thread.replies,v=>{if(v.continuationItemRenderer){const t=token(v.continuationItemRenderer);if(t&&parentId)replies.push({token:t,parent:parentId});}});}
 }
 const records:SocialStudy['records']=[];let skipped=false;
 function add(id:unknown,content:unknown,author:unknown,owner:boolean,date:unknown){if(typeof id!=='string'||!allowed.has(id)||!/^[\w.-]{1,200}$/.test(id)||typeof content!=='string'||!content.trim())return;if(content.length>20000){skipped=true;return;}const timestamp=typeof date==='string'&&/^\d{4}-\d\d-\d\dT/.test(date)&&Number.isFinite(Date.parse(date))?date:'';records.push({id:videoId+':'+id,text:content,url:WATCH+videoId+'&lc='+encodeURIComponent(id),author_id:typeof author==='string'?author.slice(0,300):null,author_role:owner?'creator':'unknown',timestamp,timestamp_status:timestamp?'known':'unknown'});}
 for(const mutation of data?.frameworkUpdates?.entityBatchUpdate?.mutations||[]){const e=mutation?.payload?.commentEntityPayload;if(e)add(e.properties?.commentId,e.properties?.content?.content,e.author?.channelId||e.author?.displayName,e.author?.isCreator===true,e.properties?.publishedTime);}
 for(const c of legacy)add(c.commentId,text(c.contentText),c.authorEndpoint?.browseEndpoint?.browseId||text(c.authorText),c.authorIsChannelOwner===true,text(c.publishedTimeText));
 let newest='';walk(data,v=>{const menu=v.sortFilterSubMenuRenderer;if(!newest&&Array.isArray(menu?.subMenuItems)){const item=menu.subMenuItems.find((m:any)=>/newest|最新/i.test(text(m?.title)))||menu.subMenuItems[1];const t=item?.serviceEndpoint?.continuationCommand?.token;if(typeof t==='string'&&t.length<=20000&&item?.selected!==true)newest=t;}});
 return {records,next,replies,skipped,unparsed:allowed.size>0&&!records.length&&!skipped,parent,newest};
}

/** Bounded per run. pool = comments read; keep = comments stored (the import limit). */
export const PUBLIC_LIMITS={pool:800,keep:500,requests:30,topRequests:12,replyRequests:5,chars:400000,budgetMs:34000};

export const PUBLIC_NOTICE='Experimental public-web collection without an API key. Not an official YouTube API integration. Relative publication dates remain unknown. Up to 800 comments are read in 30 requests per run, from the Top and Newest orders; at most 500 are kept, and short reactions, emoji and spam are left out first.';

/** Experimental, logged-out public-web reader. Fixed YouTube hosts, no cookies, credentials, CAPTCHA bypass or third-party proxy. */
export async function collectPublicYouTube(videoId:string,options:{fetcher?:typeof fetch;signal?:AbortSignal}={}):Promise<SocialStudy>{
 if(!/^[\w-]{11}$/.test(videoId))throw Error('Paste a YouTube video or Shorts URL.');
 const fetcher=options.fetcher||fetch,started=Date.now(),budget=PUBLIC_LIMITS.budgetMs;let requests=0,chars=0,partial=false;const topIds=new Set<string>(),replyIds=new Set<string>();let usedNewest=false;
 const result:SocialStudy={mode:'live',post:{platform:'YouTube',url:WATCH+videoId,title:'YouTube video',creator:'',description:''},records:[],access:'unavailable',metadata_status:'unavailable',coverage:'',notices:[],fetched_at:new Date().toISOString()};
 async function request(url:string,body?:unknown){if(Date.now()-started>=budget)throw Error('YouTube public comment collection timed out.');requests++;const signal=AbortSignal.any([AbortSignal.timeout(Math.min(10000,budget-(Date.now()-started))),...(options.signal?[options.signal]:[])]);const r=await fetcher(url,{method:body?'POST':'GET',redirect:'manual',signal,headers:{Accept:body?'application/json':'text/html','Accept-Language':'en-US,en;q=0.8',...(body?{'Content-Type':'application/json',Origin:'https://www.youtube.com'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok){await r.body?.cancel();throw Error(r.status===429?'YouTube is rate limiting public comment requests. Try again later.':r.status===403?'YouTube blocked public comment access on this network.':'YouTube public comments returned HTTP '+r.status+'.');}const reader=r.body?.getReader();if(!reader)throw Error('YouTube returned an empty page.');let size=0,output='';const decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>6000000){await reader.cancel();throw Error('YouTube returned an oversized public page.');}output+=decoder.decode(value,{stream:true});}output+=decoder.decode();return output;}
 try{
  let initial:any,player:any,cfg:any;
  for(let attempt=0;attempt<2;attempt++){
  const html=await request(WATCH+videoId+'&hl=en');initial=pageJSON(html,/(?:var\s+ytInitialData\s*=|window\["ytInitialData"\]\s*=)/);player=pageJSON(html,/(?:var\s+ytInitialPlayerResponse\s*=|window\["ytInitialPlayerResponse"\]\s*=)/);cfg=pageJSON(html,/"INNERTUBE_CONTEXT"\s*:/);
  if(player?.videoDetails?.videoId&&player.videoDetails.videoId!==videoId)throw Error('YouTube returned a different video. No comments were imported.');
  // LOGIN_REQUIRED on a public video is YouTube's bot check, which it shows to cloud servers.
  if(player?.playabilityStatus?.status==='LOGIN_REQUIRED')throw Error('YouTube requires sign-in from this server — it does this for requests from cloud servers, even for public videos. Comments were not accessed. Paste or upload the comments to continue.');
  if(player?.playabilityStatus?.status&&player.playabilityStatus.status!=='OK'){
   const ps=player.playabilityStatus;const said=typeof ps.reason==='string'?ps.reason:Array.isArray(ps.reason?.runs)?ps.reason.runs.map((r:any)=>r.text).join(''):'';
   // Live streams carry live chat, not comments: say so instead of calling the video unavailable.
   if(ps.status==='LIVE_STREAM_OFFLINE'||player?.videoDetails?.isLive||player?.videoDetails?.isLiveContent&&!player?.videoDetails?.lengthSeconds)throw Error('This is a live stream. YouTube keeps live chat separate from comments, so there are no comments to read. Paste chat or comments to continue.');
   throw Error('YouTube video is unavailable or requires sign-in'+(said?' (YouTube says: “'+said.slice(0,160)+'”)':'')+'. Public comments were not accessed.');
  }
  if(player?.videoDetails?.title){const d=player.videoDetails;result.post.title=d.title.slice(0,20000);result.post.creator=typeof d.author==='string'?d.author.slice(0,1000):'';result.post.creator_id=d.channelId;result.post.description=typeof d.shortDescription==='string'?d.shortDescription.slice(0,20000):'';result.post.thumbnail='https://i.ytimg.com/vi/'+videoId+'/hqdefault.jpg';result.metadata_status='collected';}
  if(initial)break;
  // An otherwise playable page can omit its discussion payload. Retry that response once,
  // within the original request/time limits; blocked and sign-in pages never enter this path.
  if(attempt===0&&player?.videoDetails?.videoId===videoId&&player?.playabilityStatus?.status==='OK'&&!options.signal?.aborted)continue;
  throw Error('YouTube did not return a readable public watch page.');
  }
  let section:any;walk(initial,v=>{if(!section&&v.targetId==='comments-section'&&Array.isArray(v.contents))section=v;});
  let first='';for(const item of section?.contents||[])if(item.continuationItemRenderer)first=token(item.continuationItemRenderer)||first;
  if(!first)throw Error('This public page has no accessible comment section. Comments may be disabled, empty or restricted.');
  const version=cfg?.client?.clientVersion;if(typeof version!=='string'||version.length>100)throw Error('YouTube changed its public page format. Browser capture is still available.');
  const context={client:{clientName:'WEB',clientVersion:version,hl:'en',gl:'US'}};
  const seen=new Set<string>(),tokens=new Set<string>(),replies:{token:string;parent:string}[]=[];let next=first,newest='';
  function addPage(page:ReturnType<typeof parsePublicCommentPage>,isReply:boolean){partial ||= page.skipped;for(const r of page.records){if(seen.has(r.id))continue;if(result.records.length>=PUBLIC_LIMITS.pool||chars+r.text.length>PUBLIC_LIMITS.chars){partial=true;break;}seen.add(r.id);chars+=r.text.length;result.records.push(r);(isReply?replyIds:topIds).add(r.id);}replies.push(...page.replies);newest ||= page.newest;}
  const allowed=()=>requests<PUBLIC_LIMITS.requests&&result.records.length<PUBLIC_LIMITS.pool&&chars<PUBLIC_LIMITS.chars&&Date.now()-started<budget;
  async function load(t:string,parent=''){tokens.add(t);const body=JSON.parse(await request(NEXT,{context,continuation:t}));if(body.error)throw Error('YouTube denied the public comment request.');const page=parsePublicCommentPage(body,videoId,parent);if(page.unparsed)throw Error('YouTube changed its public page format. Browser capture is still available.');addPage(page,!!parent);return page.next;}
  // 1. YouTube's default order ("Top") favours popular comments, which are mostly reactions.
  //    Read part of it, then the "Newest" order, where most questions, requests and problems are.
  const topPages=()=>requests<PUBLIC_LIMITS.topRequests;
  while(next&&allowed()&&topPages()){if(tokens.has(next)){partial=true;break;}next=await load(next);}
  if(next)partial=true;
  if(newest){usedNewest=true;let cursor=newest;while(cursor&&allowed()&&requests<PUBLIC_LIMITS.requests-PUBLIC_LIMITS.replyRequests){if(tokens.has(cursor)){partial=true;break;}cursor=await load(cursor);}if(cursor)partial=true;}
  else{while(next&&allowed()&&requests<PUBLIC_LIMITS.requests-PUBLIC_LIMITS.replyRequests){if(tokens.has(next)){partial=true;break;}next=await load(next);}if(next)partial=true;}
  // 2. Replies last: they often hold follow-up questions and the creator's own answers.
  for(const reply of replies){if(!allowed()){partial=true;break;}let c=reply.token;while(c&&allowed()){if(tokens.has(c)){partial=true;break;}c=await load(c,reply.parent);}if(c)partial=true;}
 }catch(e){partial=true;result.notices.push(e instanceof Error&&/^(YouTube |This public page)/.test(e.message)?e.message:'YouTube public comment collection could not finish. Retry or use browser capture.');}
 const dedup=new Set<string>();result.records=result.records.filter(r=>!dedup.has(r.id)&&!!dedup.add(r.id));
 // 3. Keep at most PUBLIC_LIMITS.keep comments: the least informative go first (one-word praise, emoji, spam).
 const read=result.records.length;let dropped=0;
 if(read>PUBLIC_LIMITS.keep){const keep=new Set(rankByUsefulness(result.records,r=>r.text).slice(0,PUBLIC_LIMITS.keep).map(r=>r.id));dropped=read-keep.size;result.records=result.records.filter(r=>keep.has(r.id));partial=true;}
 const top=result.records.filter(r=>topIds.has(r.id)).length,replyCount=result.records.length-top;
 result.access=result.records.length?'collected':result.metadata_status==='collected'?'metadata_only':'unavailable';
 result.collection={method:'public_web',top_level:top,replies:replyCount,requests,state:partial?'partial':'exhausted',remaining:null};
 result.coverage=!result.records.length?'No public comments were retrieved. No report has been generated.':'Live public YouTube comments · '+read+' read'+(usedNewest?' from the Top and Newest orders':'')+(dropped?', '+result.records.length+' kept ('+dropped+' short reactions, emoji or spam left out)':'')+' · '+top+' top-level, '+replyCount+' replies. '+(partial?'Partial sample; additional comments may remain.':'Returned public comment pages exhausted; hidden or restricted comments are excluded.');
 result.notices.push(PUBLIC_NOTICE);
 return result;
}
