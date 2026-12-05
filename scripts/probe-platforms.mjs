import { writeFile } from 'node:fs/promises';
import { fetchPlatform } from '../backend/intelligence/collectors.ts';
import { normalizePlatformRecords } from '../packages/adapters/src/evidence-import.ts';
const results = [];
const working = [
  ['GitHub', 'https://github.com/laurent22/joplin/issues'],
  ['Hacker News', 'https://news.ycombinator.com/item?id=8863'],
  ['App Store', 'https://apps.apple.com/us/app/todoist/id572688855'],
  ['YouTube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
];
await Promise.allSettled(working.map(async ([source,url]) => {
  try { const data = await fetchPlatform(source,url); const records = normalizePlatformRecords(source,data.payload); results.push({source, tested_url:url,status:'live_import_passed',records:records.length,coverage:data.coverage}); }
  catch(e) {results.push({source,tested_url:url,status:source === 'YouTube' && !process.env.YOUTUBE_API_KEY ? 'key_missing' : 'live_import_failed',error:e.message});}
}));
const probes = [
 ['Reddit','https://www.reddit.com/r/Notion/new.json?limit=5',data=>normalizePlatformRecords('Reddit',data)],
 ['Bilibili','https://api.bilibili.com/x/v2/reply?type=1&oid=170001&pn=1',data=>normalizePlatformRecords('Bilibili',{...data,bvid:'BV17x411w7KC'})],
 ['Stack Exchange','https://api.stackexchange.com/2.3/questions?site=stackoverflow&tagged=javascript&pagesize=3&filter=withbody',data=>normalizePlatformRecords('Stack Exchange',data)],
 ['Zhihu','https://www.zhihu.com/',null],
 ['Xiaohongshu','https://www.xiaohongshu.com/explore',null],
];
await Promise.allSettled(probes.map(async ([source,url,parse])=>{
 try {const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:parse?'application/json':'text/html','User-Agent':'GapLens-Research/1.1'}});
 if(!response.ok){results.push({source,tested_url:url,status:'blocked_or_unavailable',http_status:response.status});return;}
 if(!parse){results.push({source,tested_url:url,status:'page_reachable_only',http_status:response.status,note:'页面可访问不代表评论可获取；只支持用户提供的原文 JSON。'});return;}
 const records=parse(await response.json());results.push({source,tested_url:url,status:'public_response_import_passed',records:records.length,note:'一次公开响应解析测试；没有自动收集器，不承诺稳定接入。'});
 }catch(e){results.push({source,tested_url:url,status:'blocked_or_unavailable',error:e.message});}
}));
const report={checked_at:new Date().toISOString(),environment:'本机网络（用户时区 Asia/Kuala_Lumpur；不是中国大陆网络）',scope:'9 个代表性平台、固定端点、单次只读测试。部分连接样例与竞品无关，不用于市场结论；不能推断全网、全部页面或大陆可用性。',results:results.sort((a,b)=>a.source.localeCompare(b.source))};
await writeFile(new URL('../docs/platform-live-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
