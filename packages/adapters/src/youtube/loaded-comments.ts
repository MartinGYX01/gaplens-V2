import type {SocialStudy} from '@gaplens/types';
import {parseYouTubeUrl} from './url';
import {YouTubeAdapter} from './index';
export const GET_LOADED_COMMENTS='gaplens:get-loaded-comments';
function fingerprint(text:string){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return(h>>>0).toString(36);}
/** User-triggered DOM capture only. No scroll, fetch, hidden API or background collection. */
export function readLoadedYouTubeComments(url:string,doc:Document):SocialStudy|null{
 const parsed=parseYouTubeUrl(url);if(!parsed||new URL(url).pathname!=='/watch')return null;
 const content=new YouTubeAdapter().readContent({url,document:doc});if(!content)return null;
 const study:SocialStudy={post:{platform:'YouTube',url:parsed.canonicalUrl,title:content.title||'YouTube video',creator:content.channel?.name||'',description:''},records:[],access:'metadata_only',metadata_status:content.title?'collected':'unavailable',coverage:'Only comments already loaded on this YouTube watch page. Not the complete discussion. Relative publication dates remain unknown; some source links point to the video.',notices:[],fetched_at:new Date().toISOString()};
 const watch=doc.querySelector('ytd-watch-flexy');if(watch?.getAttribute('video-id')!==parsed.videoId){study.notices.push('The page is still changing videos. Wait for the new video and capture again.');return study;}
 const seen=new Set<string>();
 for(const comment of watch.querySelectorAll('ytd-comment-view-model, ytd-comment-renderer')){
  if(study.records.length>=500)break;if(comment.closest('[hidden],[aria-hidden="true"]'))continue;
  const text=comment.querySelector('[id="content-text"]')?.textContent?.trim();if(!text||text.length>20000)continue;
  const anchor=comment.querySelector<HTMLAnchorElement>('[id="author-text"]');let author:string|null=null;
  try{const u=new URL(anchor?.getAttribute('href')||'',parsed.canonicalUrl);if(['www.youtube.com','youtube.com'].includes(u.hostname)&&/^\/(?:@|channel\/)/.test(u.pathname))author=u.pathname;}catch{}
  let source=parsed.canonicalUrl;let commentId='';
  for(const a of comment.querySelectorAll<HTMLAnchorElement>('a[href]')){try{const u=new URL(a.getAttribute('href')||'',parsed.canonicalUrl);const video=parseYouTubeUrl(u.href);const id=u.searchParams.get('lc');if(video?.videoId===parsed.videoId&&id&&/^[\w.-]{1,200}$/.test(id)){commentId=id;source=parsed.canonicalUrl+'&lc='+encodeURIComponent(id);break;}}catch{}}
  const stable=commentId||fingerprint((author||'')+'\n'+text);if(seen.has(stable))continue;seen.add(stable);
  const rawDate=comment.querySelector('time[datetime]')?.getAttribute('datetime')||'';const timestamp=/^\d{4}-\d{2}-\d{2}T/.test(rawDate)&&Number.isFinite(Date.parse(rawDate))&&Date.parse(rawDate)<=Date.now()+60000?new Date(rawDate).toISOString():'';
  let owner=comment.hasAttribute('is-author-channel-owner')||comment.querySelector('.author-is-channel-owner,[is-author-channel-owner]')!==null;
  try{if(author&&content.channel?.url&&new URL(content.channel.url).pathname.toLowerCase()===author.toLowerCase())owner=true;}catch{}
  study.records.push({id:parsed.videoId+':'+stable,text,url:source,author_id:author,author_role:owner?'creator':'unknown',timestamp,timestamp_status:timestamp?'known':'unknown'});
 }
 if(study.records.length)study.access='collected';return study;
}

/** Explicit user action may load a bounded visible sample; no hidden API or login bypass. */
export async function captureVisibleYouTubeComments(url:string,doc:Document,options:{loadMore?:boolean;signal?:AbortSignal;isCurrent?:()=>boolean}={}){
 if(options.signal?.aborted||options.isCurrent?.()===false)return null;
 const initial=readLoadedYouTubeComments(url,doc);if(!initial)return null;const win=doc.defaultView;const position=win?.scrollY||0;const started=Date.now();const merged=new Map<string,SocialStudy['records'][number]>();let snapshot=initial,unchanged=0,previous=0,chars=0;
 try{if(options.loadMore)win?.scrollTo?.({top:Math.max(position,1000),behavior:'instant'});const commentsRoot=[...doc.querySelectorAll('ytd-comments')].find(e=>!e.closest('[hidden],[aria-hidden="true"]'));if(options.loadMore)commentsRoot?.scrollIntoView?.({block:'start',behavior:'instant'});
  for(let step=0;step<15&&Date.now()-started<8000;step++){
   if(options.signal?.aborted||options.isCurrent?.()===false)return null;
   const next=readLoadedYouTubeComments(url,doc);if(!next)return null;snapshot=next;
   for(const record of next.records){if(merged.has(record.id))continue;if(merged.size>=100||chars+record.text.length>200000)break;merged.set(record.id,record);chars+=record.text.length;}
   unchanged=merged.size===previous?unchanged+1:0;previous=merged.size;
   if(merged.size>=100||chars>=200000||!options.loadMore&&merged.size>0||merged.size>0&&unchanged>=3)break;
   if(options.loadMore){if(!next.records.length)win?.scrollTo?.({top:Math.max(position,1000),behavior:'instant'});const last=[...doc.querySelectorAll('ytd-comments ytd-comment-view-model,ytd-comments ytd-comment-renderer')].filter(e=>!e.closest('[hidden],[aria-hidden="true"]')).at(-1);last?.scrollIntoView?.({block:'end',behavior:'instant'});}
   await new Promise<void>(resolve=>{const timer=setTimeout(done,450);function done(){clearTimeout(timer);options.signal?.removeEventListener('abort',done);resolve();}options.signal?.addEventListener('abort',done,{once:true});});
  }
  if(options.signal?.aborted||options.isCurrent?.()===false)return null;
  return {...snapshot,records:[...merged.values()],access:merged.size?'collected' as const:snapshot.access,coverage:options.loadMore?'Visible YouTube comments captured after bounded page loading. Up to 100 records; not the complete discussion. Publication dates remain unknown unless explicitly available.':snapshot.coverage};
 }finally{if(options.loadMore&&options.isCurrent?.()!==false)win?.scrollTo?.({top:position,behavior:'instant'});}
}
