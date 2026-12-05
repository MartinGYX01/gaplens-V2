import type { Source } from '@gaplens/types';
export interface FeedbackLink { source:Source; mode:'automatic'|'key_required'|'paste'|'website'|'metadata'; url:string }
/** Shared by the form, existing reports and discovery; never guesses unknown hosts. */
export function identifyFeedbackLink(input:string):FeedbackLink {
 let url:URL;try{url=new URL(input);}catch{return {source:'Other',mode:'website',url:input};}
 const host=url.hostname.toLowerCase().replace(/^www\./,'');
 const matches=(domain:string)=>host===domain||host.endsWith('.'+domain);
 if(matches('instagram.com'))return {source:'Instagram',mode:'key_required',url:input};
 if(matches('facebook.com')||host==='fb.watch'||host==='fb.com')return {source:'Facebook',mode:'key_required',url:input};
 if(matches('tiktok.com'))return {source:'TikTok',mode:'metadata',url:input};
 if(matches('douyin.com')||host==='iesdouyin.com')return {source:'Douyin',mode:'paste',url:input};
 if(matches('x.com')||matches('twitter.com'))return {source:'X',mode:'metadata',url:input};
 if(matches('linkedin.com'))return {source:'LinkedIn',mode:'paste',url:input};
 if(matches('threads.net')||matches('threads.com'))return {source:'Threads',mode:'paste',url:input};
 if(matches('pinterest.com')||host==='pin.it')return {source:'Pinterest',mode:'paste',url:input};
 if(matches('snapchat.com'))return {source:'Snapchat',mode:'paste',url:input};
 if(matches('xiaohongshu.com')||host==='xhslink.com')return {source:'Xiaohongshu',mode:'paste',url:input};
 if(matches('zhihu.com')||host==='zhuanlan.zhihu.com')return {source:'Zhihu',mode:'paste',url:input};
 if(matches('bilibili.com')||host==='b23.tv')return {source:'Bilibili',mode:'paste',url:input};
 if(matches('reddit.com')||host==='redd.it')return {source:'Reddit',mode:'paste',url:input};
 if(matches('stackoverflow.com')||matches('stackexchange.com'))return {source:'Stack Exchange',mode:'paste',url:input};
 if(host==='github.com')return {source:'GitHub',mode:'automatic',url:input};
 if(host==='apps.apple.com')return {source:'App Store',mode:'automatic',url:input};
 if(host==='news.ycombinator.com')return {source:'Hacker News',mode:'automatic',url:input};
 if(host==='youtube.com'||host==='m.youtube.com'||host==='music.youtube.com'||host==='youtu.be')return {source:'YouTube',mode:'key_required',url:input};
 return {source:'Other',mode:'website',url:input};
}
