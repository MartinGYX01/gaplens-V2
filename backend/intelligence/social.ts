import savedYouTube from '../../apps/extension/src/youtube-snapshot.json' with {type:'json'};
import {collectYouTubeComments} from './youtube-comments.ts';
import {identifyFeedbackLink} from '../../packages/core/src/source-links.ts';
import {fetchPlatform} from './collectors.ts';
import {normalizePlatformRecords,type ImportedRecord} from '../../packages/adapters/src/evidence-import.ts';
import type {SocialPost,SocialStudy,Source} from '@gaplens/types';

type Env=Record<string,string|undefined>;
export const SOCIAL_CONNECTIONS=[
 {platform:'Instagram',kind:'authorization',scope:'Comments on media owned by the connected professional account.',docs:'https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started',requirements:['IG_ACCESS_TOKEN','IG_USER_ID','IG_GRAPH_VERSION']},
 {platform:'Facebook',kind:'authorization',scope:'Supported numeric Page posts with approved Page read permissions. Personal posts and groups are not included.',docs:'https://developers.facebook.com/docs/graph-api/reference/page-post/comments',requirements:['FB_PAGE_ACCESS_TOKEN','FB_GRAPH_VERSION']},
 {platform:'TikTok',kind:'public_metadata',scope:'Public oEmbed title, creator and cover. Comments require separately approved Research API access.',docs:'https://developers.tiktok.com/doc/embed-videos',requirements:[]},
 {platform:'Douyin',kind:'approval_required',scope:'The documented comment capability requires an approved Douyin mini-app and the video owner’s authorization.',docs:'https://developer.open-douyin.com/docs/resource/zh-CN/mini-app/develop/server/video-id-convert/video-review-data/comment-list',requirements:[]},
 {platform:'Xiaohongshu',kind:'upload',scope:'Link identification and uploaded comments. No general note-comment API has been verified.',docs:'https://open.xiaohongshu.com/',requirements:[]},
 {platform:'YouTube',kind:'api_key',scope:'Public video preview without a key. With a server API key, comments and replies are collected across pages in bounded batches; partial coverage is labeled.',docs:'https://developers.google.com/youtube/v3/guides/implementation/comments',requirements:['YOUTUBE_API_KEY']},
 {platform:'Bilibili',kind:'experimental_public',scope:'Video context and the returned first comment page. Uses a public web endpoint, not a guaranteed official integration.',docs:'https://open.bilibili.com/',requirements:[]},
 {platform:'Reddit',kind:'upload',scope:'Paste a discussion link and upload its comments. No OAuth collector is configured.',docs:'https://www.reddit.com/dev/api/',requirements:[]},
 {platform:'X',kind:'public_metadata',scope:'Public post text via oEmbed when available. Replies are not retrieved.',docs:'https://docs.x.com/x-for-websites/oembed-api',requirements:[]},
 {platform:'LinkedIn',kind:'upload',scope:'Link identification and uploaded comments.',docs:'https://learn.microsoft.com/en-us/linkedin/',requirements:[]},
 {platform:'Threads',kind:'upload',scope:'Link identification and uploaded comments; no account connection configured.',docs:'https://developers.facebook.com/docs/threads',requirements:[]},
 {platform:'Pinterest',kind:'upload',scope:'Link identification and uploaded feedback.',docs:'https://developers.pinterest.com/',requirements:[]},
 {platform:'Snapchat',kind:'upload',scope:'Link identification and uploaded feedback.',docs:'https://developers.snap.com/',requirements:[]},
] as const;
export function socialConnections(env:Env={},publicYouTube=false){return SOCIAL_CONNECTIONS.map(c=>{
 if(c.platform==='YouTube'&&publicYouTube&&!env.YOUTUBE_API_KEY)return {platform:c.platform,kind:'public_web',scope:'Public comments are fetched automatically without a key using an experimental public-web reader.',docs:c.docs,configured:true,requirements:[]};
 return {platform:c.platform,kind:c.kind,scope:c.scope,docs:c.docs,configured:c.requirements.length>0&&c.requirements.every(k=>!!env[k]),requirements:c.requirements};
});}
const hostIs=(host:string,domain:string)=>host===domain||host.endsWith('.'+domain);
function validUrl(input:string){let u:URL;try{u=new URL(input);}catch{throw Error('Enter a complete HTTPS post or video URL.');}if(u.protocol!=='https:'||u.port||u.username||u.password||input.length>3000)throw Error('Use a public HTTPS link without credentials or a custom port.');return u;}
const plain=(s:unknown)=>typeof s==='string'?s.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim():'';
const number=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:undefined;
const thumbnail=(value:unknown)=>{if(typeof value!=='string')return undefined;try{const u=new URL(value.replace(/^http:/,'https:'));if(u.protocol!=='https:'||u.username||u.password)return undefined;const hosts=['ytimg.com','hdslb.com','muscdn.com','tiktokcdn.com','tiktokcdn-us.com','fbcdn.net','cdninstagram.com'];return hosts.some(h=>hostIs(u.hostname,h))?u.href:undefined;}catch{return undefined;}};

/** All network targets are platform-controlled. Third-party embed HTML is never executed. */
export async function researchSocial(input:string,options:{env?:Env;fetcher?:typeof fetch;publicYouTube?:(videoId:string)=>Promise<SocialStudy>}={}):Promise<SocialStudy>{
 let u=validUrl(input);const env=options.env||{};const fetcher=options.fetcher||fetch;const source=identifyFeedbackLink(u.href).source;
 if(source==='Other')throw Error('This link is not from a supported social platform. Choose a post or video URL, or add feedback to an existing study.');
 const post:SocialPost={platform:source,url:u.href,title:source+' link study',creator:'',description:''};
 const result:SocialStudy={mode:'live',post,records:[],access:'upload_required',metadata_status:'unavailable',coverage:'No comments collected yet.',notices:[],fetched_at:new Date().toISOString()};
 const get=async(target:string,token?:string)=>{
   const response=await fetcher(target,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{Accept:'application/json',...(token?{Authorization:'Bearer '+token}:{})}});
   if(!response.ok){if(target.startsWith('https://www.googleapis.com/')){let reason='';try{const error=await response.json() as any;reason=error.error?.errors?.[0]?.reason||error.error?.details?.[0]?.reason||'';}catch{}const messages:Record<string,string>={commentsDisabled:'YouTube comments are disabled for this video.',quotaExceeded:'YouTube API quota was exceeded. Retry later or use browser capture.',dailyLimitExceeded:'YouTube API daily quota was exceeded.',keyInvalid:'The YouTube API key is invalid. Check the server configuration.',API_KEY_INVALID:'The YouTube API key is invalid. Check the server configuration.',videoNotFound:'YouTube could not find this video.',forbidden:'YouTube denied comment access for this video.'};if(messages[reason])throw Error(messages[reason]);}throw Error('The platform returned HTTP '+response.status+'. Existing feedback is retained.');}
   const reader=response.body?.getReader();if(!reader)throw Error('The platform returned an empty response.');let bytes=0;const parts:Uint8Array[]=[];
   while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2_000_000){await reader.cancel();throw Error('The platform response exceeded the safe size limit.');}parts.push(value);}
   const body=new Uint8Array(bytes);let offset=0;for(const p of parts){body.set(p,offset);offset+=p.length;}const data=JSON.parse(new TextDecoder().decode(body));if(data.error)throw Error('The platform denied access. Check account ownership, permissions and application review.');return data;
 };
 const embed=(b:any)=>{if(!plain(b.title)&&!plain(b.author_name))throw Error('No public post details were returned.');post.title=plain(b.title).slice(0,20000)||post.title;post.description=plain(b.title).slice(0,20000);post.creator=plain(b.author_name);post.thumbnail=thumbnail(b.thumbnail_url);result.metadata_status='collected';};
 const records=(data:any[],mapper:(r:any)=>ImportedRecord)=>data.slice(0,100).map(mapper).filter(r=>r.id&&r.text.trim()&&r.text.length<=20000&&(!r.timestamp||Number.isFinite(Date.parse(r.timestamp))));
 try{
  if(source==='TikTok'){
   if(['vm.tiktok.com','vt.tiktok.com'].includes(u.hostname)||u.pathname.startsWith('/t/')){
    for(let i=0;i<4;i++){const response=await fetcher(u.href,{redirect:'manual',signal:AbortSignal.timeout(12000)});if(![301,302,303,307,308].includes(response.status)){await response.body?.cancel();break;}const location=response.headers.get('location');await response.body?.cancel();if(!location)throw Error('The share link did not resolve. Paste the full video link.');const next=validUrl(new URL(location,u).href);if(!hostIs(next.hostname,'tiktok.com'))throw Error('The share link left TikTok. Paste the full video link.');u=next;}
   }
   if(!/^\/@[^/]+\/video\/\d+\/?$/.test(u.pathname))throw Error('Paste a TikTok video link with /@creator/video/ID.');post.url=u.origin+u.pathname;embed(await get('https://www.tiktok.com/oembed?url='+encodeURIComponent(post.url)));result.access='metadata_only';result.coverage='Public video context only. No audience comments were retrieved.';
  }else if(source==='YouTube'){
   const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1];if(!id||!/^[\w-]{11}$/.test(id))throw Error('Paste a YouTube video or Shorts URL.');post.url='https://www.youtube.com/watch?v='+id;
   if(!env.YOUTUBE_API_KEY&&options.publicYouTube){const live=await options.publicYouTube(id);return live;}
   if(!env.YOUTUBE_API_KEY&&post.url===savedYouTube.post.url)return {...savedYouTube as SocialStudy,notices:['Saved YouTube snapshot captured on 16 October 2026. Live collection was not performed; only this example URL has a saved fallback.']};
   try{embed(await get('https://www.youtube.com/oembed?url='+encodeURIComponent(post.url)+'&format=json'));}catch(e){result.notices.push(e instanceof Error?e.message:'Video preview unavailable.');}
   if(env.YOUTUBE_API_KEY){const batch=await collectYouTubeComments(id,env.YOUTUBE_API_KEY,get);result.records=batch.records;result.collection=batch.collection;result.notices.push(...batch.notices);result.access=batch.records.length?'collected':'metadata_only';result.coverage=batch.coverage;}else{result.access='requires_connection';result.coverage='Video context is public. Comment collection needs the site owner to configure a YouTube API key.';}
  }else if(source==='Bilibili'){
   const bvid=u.pathname.match(/\/video\/(BV[\w]{10})/)?.[1];if(!bvid)throw Error('Paste the full Bilibili /video/BV… link, not a shortened share link.');post.url='https://www.bilibili.com/video/'+bvid+'/';
   const b=await get('https://api.bilibili.com/x/web-interface/view?bvid='+bvid);if(b.code!==0||!b.data?.aid)throw Error('Bilibili did not return a public video.');const d=b.data;post.title=plain(d.title);post.creator=plain(d.owner?.name);post.creator_id=String(d.owner?.mid||'');post.description=plain(d.desc).slice(0,20000);post.thumbnail=thumbnail(d.pic);post.published_at=new Date(d.pubdate*1000).toISOString();post.metrics={views:number(d.stat?.view),likes:number(d.stat?.like),comments:number(d.stat?.reply)};result.metadata_status='collected';
   try{const comments=await get('https://api.bilibili.com/x/v2/reply?type=1&oid='+encodeURIComponent(String(d.aid))+'&sort=2&pn=1&ps=20');if(comments.code!==0)throw Error('Bilibili denied the public comment request.');result.records=normalizePlatformRecords('Bilibili',{...comments,bvid}).map(r=>({...r,author_role:r.author_id===post.creator_id?'creator':'audience'}));result.access='collected';result.coverage='Returned first page: '+result.records.length+' comments. Nested replies are excluded; the platform may return only a restricted sample.';}catch(e){result.access='metadata_only';result.notices.push(e instanceof Error?e.message:'No comments returned.');}
   result.notices.push('Experimental public-web adapter. Availability may vary by network and platform changes. Video-wide comment counts are not the analyzed sample size.');
  }else if(source==='Instagram'){
   const shortcode=u.pathname.match(/^\/(?:p|reel|tv)\/([\w-]+)/)?.[1];if(!shortcode)throw Error('Paste an Instagram post or reel URL, not a profile or Story.');
   if(!env.IG_ACCESS_TOKEN||!env.IG_USER_ID||!env.IG_GRAPH_VERSION){result.access='requires_connection';result.coverage='Requires a connected Instagram professional account and approved comment permissions. Arbitrary competitor comments are not granted by login.';}
   else{if(!/^v\d+\.\d+$/.test(env.IG_GRAPH_VERSION)||!/^\d+$/.test(env.IG_USER_ID))throw Error('Instagram server configuration is invalid.');const base='https://graph.instagram.com/'+env.IG_GRAPH_VERSION;let after='';let media:any;
    for(let page=0;page<2&&!media;page++){const b=await get(base+'/'+env.IG_USER_ID+'/media?fields=id,caption,permalink,timestamp,media_type,username&limit=50'+(after?'&after='+encodeURIComponent(after):''),env.IG_ACCESS_TOKEN);media=(b.data||[]).find((x:any)=>{try{return new URL(x.permalink).pathname.match(/^\/(?:p|reel|tv)\/([\w-]+)/)?.[1]===shortcode;}catch{return false;}});after=b.paging?.cursors?.after||'';if(!b.paging?.next)break;}
    if(!media){result.access='requires_connection';result.coverage='Not found in the connected account within the 100-media scan limit. Upload comments for other accounts.';}
    else{post.title=plain(media.caption).slice(0,20000)||'Instagram post';post.description=plain(media.caption).slice(0,20000);post.creator=plain(media.username);post.published_at=media.timestamp;result.metadata_status='collected';const b=await get(base+'/'+encodeURIComponent(media.id)+'/comments?fields=id,text,timestamp,username&limit=50',env.IG_ACCESS_TOKEN);result.records=records(b.data||[],r=>({id:String(r.id||''),text:typeof r.text==='string'?r.text.trim():'',url:post.url,timestamp:r.timestamp||'',timestamp_status:r.timestamp?'known':'unknown',author_id:r.username||null,author_role:r.username&&r.username===post.creator?'creator':'audience'}));result.access='collected';result.coverage='Connected account’s post: first page, up to 50 comments. Replies and further pages are not included.';}
   }
  }else if(source==='Facebook'){
   const path=u.pathname.match(/^\/(\d+)\/posts\/(\d+)\/?$/);const pageId=path?.[1]||(u.pathname==='/permalink.php'?u.searchParams.get('id'):null);const postId=path?.[2]||(u.pathname==='/permalink.php'?u.searchParams.get('story_fbid'):null);
   if(!env.FB_PAGE_ACCESS_TOKEN||!env.FB_GRAPH_VERSION){result.access='requires_connection';result.coverage='Requires approved Facebook Page read permissions. Personal posts, groups and Reels are not included.';}
   else if(!pageId||!postId||!/^\d+$/.test(pageId)||!/^\d+$/.test(postId)){result.access='upload_required';result.coverage='This Facebook URL cannot be mapped safely to a numeric Page post. Use a numeric Page post or upload comments.';}
   else{if(!/^v\d+\.\d+$/.test(env.FB_GRAPH_VERSION))throw Error('Facebook server configuration is invalid.');const base='https://graph.facebook.com/'+env.FB_GRAPH_VERSION;const id=pageId+'_'+postId;const b=await get(base+'/'+id+'?fields=id,message,created_time,permalink_url',env.FB_PAGE_ACCESS_TOKEN);if(b.id!==id)throw Error('The returned Facebook post did not match the requested Page post.');post.title=plain(b.message).slice(0,20000)||'Facebook Page post';post.description=plain(b.message).slice(0,20000);post.published_at=b.created_time;result.metadata_status='collected';const c=await get(base+'/'+id+'/comments?fields=id,message,created_time,from,like_count&limit=50',env.FB_PAGE_ACCESS_TOKEN);result.records=records(c.data||[],r=>({id:String(r.id||''),text:typeof r.message==='string'?r.message.trim():'',url:post.url,timestamp:r.created_time||'',timestamp_status:r.created_time?'known':'unknown',author_id:r.from?.id||null,author_role:r.from?.id===pageId?'creator':r.from?.id?'audience':'unknown'}));result.access='collected';result.coverage='Approved Page post: first page, up to 50 comments. Replies are not included.';}
  }else if(source==='X'){
   if(!/^\/[^/]+\/status\/\d+/.test(u.pathname))throw Error('Paste an X post URL with /status/ID.');const b=await get('https://publish.x.com/oembed?url='+encodeURIComponent(u.href)+'&omit_script=true');post.creator=plain(b.author_name);post.description=plain(b.html).slice(0,20000);post.title=post.description||'X post';result.metadata_status='collected';result.access='metadata_only';result.coverage='Public post text only. Replies are not retrieved.';
  }else if(['GitHub','Hacker News','App Store'].includes(source)){
   const b=await fetchPlatform(source,u.href,{env,fetcher});result.records=normalizePlatformRecords(source,b.payload);result.access='collected';result.coverage=b.coverage;post.title=source+' feedback study';
  }else{
   result.coverage=source==='Douyin'?'Douyin’s documented comment API requires an approved mini-app and owner authorization. Upload comments to analyze this link.':'This platform is identified, but automatic comments are not connected. Upload or paste actual feedback to generate findings.';
  }
 }catch(e){result.access=result.metadata_status==='collected'?'metadata_only':'unavailable';result.notices.push(!!e&&typeof e==='object'&&'name' in e&&e.name==='TimeoutError'?'The platform timed out. Retry or add comments below.':e instanceof Error?e.message:'The platform could not be reached.');}
 return result;
}
