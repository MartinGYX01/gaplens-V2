import { expect, it } from 'vitest';
import { normalizePlatformRecords, recordsToSignals, IMPORT_PLATFORMS } from '@gaplens/adapters';
import { createSampleWorkspace, parseWorkspace, summarizeGap } from '@gaplens/core';
import { fetchPlatform } from '../backend/intelligence/collectors';
const timestamp = '2026-10-01T00:00:00Z';
const records = [{ id:'post-1', text:'I switched from this tool.',url:'https://example.com/post/1',timestamp,author_id:'u1'}];
it.each(IMPORT_PLATFORMS)('%s imports normalized original records, preserving source/time and requiring review', source => {
  const imported=normalizePlatformRecords(source,{records}); expect(imported[0]?.text).toBe(records[0]!.text);
  const signals=recordsToSignals(source,imported,'motion');
  expect(signals[0]).toMatchObject({source,provenance:'manual',review_status:'pending',signal_type:'switching',gap_id:null});
  const workspace=createSampleWorkspace();workspace.signals.push(...signals);expect(parseWorkspace(workspace).signals).toHaveLength(17);
});
it('imports GitHub issues/comments but filters pull requests',()=>{
 const row={id:123,html_url:'https://github.com/test/repo/issues/3',created_at:timestamp,body:'It fails offline.',title:'Offline',user:{login:'u'}};
 expect(normalizePlatformRecords('GitHub',[row,{...row,id:124,pull_request:{}}])).toHaveLength(1);
 expect(normalizePlatformRecords('GitHub',[row])[0]?.id).toBe('/test/repo:123');
});
it('imports native Reddit, YouTube, App Store, Bilibili, HN and Stack Exchange response shapes',()=>{
 const fixtures: [Parameters<typeof normalizePlatformRecords>[0],unknown][]=[
 ['Reddit',{data:{children:[{kind:'t1',data:{name:'t1_c1',body:'Too expensive',created_utc:1790812800,permalink:'/r/test/comments/a/b/c1/',author:'u'}}]}}],
 ['YouTube',{items:[{snippet:{videoId:'dQw4w9WgXcQ',topLevelComment:{id:'c1',snippet:{textOriginal:'Needs manual steps',publishedAt:timestamp,authorDisplayName:'u'}}}}]}],
 ['App Store',{source_url:'https://apps.apple.com/us/app/id123',feed:{entry:[{id:{label:'123'},title:{label:'Feedback'},content:{label:'I would pay for offline access'},updated:{label:timestamp},author:{name:{label:'u'}}}]}}],
 ['Bilibili',{bvid:'BV17x411w7KC',data:{replies:[{rpid_str:'123',ctime:1790812800,content:{message:'换成别的软件了'},member:{mid:'1'}}]}}],
 ['Hacker News',[{id:123,type:'comment',text:'I moved away',by:'u',time:1790812800}]],
 ['Stack Exchange',{items:[{question_id:123,body:'Task fails',link:'https://stackoverflow.com/questions/123',creation_date:1790812800,owner:{user_id:1}}]}],
 ];
 for(const [source,payload] of fixtures){const result=normalizePlatformRecords(source,payload);expect(result).toHaveLength(1);expect(result[0]?.timestamp).toContain('T');expect(result[0]?.url).toMatch(/^https:/);}
});
it('does not claim unsupported source scraping or accept incomplete exported records',()=>{
 expect(()=>normalizePlatformRecords('Zhihu',{data:[]})).toThrow('需要统一');
 expect(()=>normalizePlatformRecords('YouTube',{items:[]})).toThrow('没有可导入');
 expect(()=>normalizePlatformRecords('Reddit',{records:[{...records[0],url:'javascript:alert(1)'}]})).toThrow();
 expect(()=>normalizePlatformRecords('Reddit',{records:[{...records[0],timestamp:null}]})).toThrow();
});
it('pins collector hosts and distinguishes key missing, upstream errors and unsupported platforms',async()=>{
 await expect(fetchPlatform('GitHub','https://127.0.0.1/secret')).rejects.toThrow('github.com');
 await expect(fetchPlatform('YouTube','https://www.youtube.com/watch?v=dQw4w9WgXcQ',{env:{}})).rejects.toThrow('YOUTUBE_API_KEY');
 await expect(fetchPlatform('Zhihu','https://www.zhihu.com/')).rejects.toThrow('不支持 URL');
 await expect(fetchPlatform('GitHub','https://github.com/x/y/issues',{fetcher:async()=>new Response('',{status:403})})).rejects.toThrow('HTTP 403');
});
it('pending evidence cannot contribute to gap aggregates',()=>{
 const workspace=createSampleWorkspace();workspace.signals[0]!.review_status='pending';
 expect(summarizeGap(workspace.gaps[0]!,workspace.signals).evidence).toHaveLength(5);
});
