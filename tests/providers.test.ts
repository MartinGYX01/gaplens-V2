import { expect,it,vi } from 'vitest';
import { analyzeWithProvider,analyzeAutomatically,validateModelAnalysis,providerConfig } from '../backend/intelligence/providers';
import { createSampleWorkspace,buildRecommendations,competitorResearch } from '@gaplens/core';
const input=()=>[{...createSampleWorkspace().signals[0]!,provenance:'manual' as const}];
const valid=()=>({classifications:[{id:input()[0]!.id,type:'pain',confidence:.8,reason:'Describes a scheduling constraint',quote:'My shifts change every week.'}],recommendations:[{title:'Verify rescheduling',rationale:'Reported scheduling constraint',next_step:'Interview this workflow',evidence_ids:[input()[0]!.id]}]});
it.each(['qwen','deepseek'] as const)('%s has a compatible server-side request contract',async provider=>{
 let request:any;let destination='';
 const result=await analyzeWithProvider(provider,input(),{audience:'developers'}, {env:{DASHSCOPE_API_KEY:'test-key',DASHSCOPE_WORKSPACE_ID:'test-workspace',DEEPSEEK_API_KEY:'test-key'},fetcher:async(url,options)=>{destination=String(url);request=JSON.parse(String(options?.body));return Response.json({choices:[{message:{content:JSON.stringify(valid())}}]});}});
 expect(request.response_format).toEqual({type:'json_object'});expect(request.messages[0].content).toContain('JSON');expect(result.result.recommendations[0]?.evidence_ids).toEqual([input()[0]!.id]);
 expect(destination).toContain(provider==='qwen'?'cn-beijing.maas.aliyuncs.com':'api.deepseek.com');
 expect(JSON.stringify(result)).not.toContain('test-key');
});
it('requires credentials, pins qwen region and never analyzes demo records as real',async()=>{
 await expect(analyzeWithProvider('deepseek',input(),{}, {env:{}})).rejects.toThrow('尚未配置');
 expect(()=>providerConfig('qwen',{QWEN_BASE_URL:'https://evil.example.com'})).toThrow('official regional');
 await expect(analyzeWithProvider('deepseek',createSampleWorkspace().signals,{}, {env:{DEEPSEEK_API_KEY:'test'}})).rejects.toThrow('真实证据');
});
it('rejects invented IDs, invented original quotes, incomplete classification and invalid confidence',()=>{
 for(const update of [{id:'unknown'},{quote:'Not in the original'},{confidence:2}]) {const data=valid();Object.assign(data.classifications[0]!,update);expect(()=>validateModelAnalysis(data,input())).toThrow();}
 const data=valid();data.recommendations[0]!.evidence_ids=['fake'];expect(()=>validateModelAnalysis(data,input())).toThrow('证据引用');
 expect(()=>validateModelAnalysis({classifications:[],recommendations:[]},input())).toThrow('覆盖');
});
it('does not leak upstream service messages and handles invalid JSON without fabricating a result',async()=>{
 await expect(analyzeWithProvider('deepseek',input(),{},{env:{DEEPSEEK_API_KEY:'test'},fetcher:async()=>new Response('secret upstream body',{status:401})})).rejects.toThrow('HTTP 401');
 await expect(analyzeWithProvider('deepseek',input(),{},{env:{DEEPSEEK_API_KEY:'test'},fetcher:async()=>Response.json({choices:[{message:{content:'invalid'}}]})})).rejects.toThrow('合法 JSON');
});
it('personalization changes the leading direction and uses each competitors own evidence',()=>{
 const workspace=createSampleWorkspace();workspace.builder_profile={audience:'travelling developers',focus:'portable-data',constraints:'one person'};
 expect(buildRecommendations(workspace)[0]?.id).toBe('portable-data');
 expect(buildRecommendations(workspace)[0]?.next_step).toContain('travelling developers');
 const motion=competitorResearch(workspace,workspace.competitors[0]!);const notion=competitorResearch(workspace,workspace.competitors[3]!);
 expect(motion.gaps[0]?.id).not.toBe(notion.gaps[0]?.id);
 expect(motion.excerpts.every(s=>s.competitor_id==='motion')).toBe(true);
});
it('actual pending feedback does not silently fall back to demo development advice',()=>{
 const workspace=createSampleWorkspace();workspace.signals.push({...input()[0]!,id:'actual',review_status:'pending'});
 expect(buildRecommendations(workspace)).toEqual([]);
});

it('Qwen accepts official Singapore keys without a separate base URL and rejects lookalike endpoints',()=>{expect(providerConfig('qwen',{DASHSCOPE_API_KEY:'fixture'})).toMatchObject({endpoint:'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',region:'Singapore'});expect(providerConfig('qwen',{DASHSCOPE_API_KEY:'fixture',QWEN_REGION:'beijing'}).endpoint).toContain('dashscope.aliyuncs.com');expect(()=>providerConfig('qwen',{QWEN_BASE_URL:'https://dashscope-intl.aliyuncs.com.attacker.test/compatible-mode/v1'})).toThrow();expect(()=>providerConfig('qwen',{QWEN_BASE_URL:'https://dashscope-intl.aliyuncs.com/another/path'})).toThrow();});
it('automatic routing falls back to a configured second provider and cites the actual provider',async()=>{const calls:string[]=[];const result=await analyzeAutomatically(input(),{}, {language:'en',env:{DEEPSEEK_API_KEY:'auto-fixture-1',DASHSCOPE_API_KEY:'auto-fixture-1'},fetcher:async url=>{calls.push(String(url));return String(url).includes('deepseek')?new Response('',{status:503}):Response.json({choices:[{message:{content:JSON.stringify(valid())}}]});}});expect(calls[0]).toContain('deepseek');expect(calls[1]).toContain('dashscope-intl');expect(result.provider).toBe('qwen');expect(result.routing.attempts.map(v=>v.status)).toEqual(['unavailable','success']);});
it('automatic routing does not invent a provider when no key exists',async()=>{const fetcher=vi.fn();await expect(analyzeAutomatically(input(),{},{env:{},fetcher})).rejects.toThrow('No AI provider');expect(fetcher).not.toHaveBeenCalled();});
it('authentication failures trigger a cooldown while preserving a healthy fallback',async()=>{const env={DEEPSEEK_API_KEY:'auth-fixture-2',DASHSCOPE_API_KEY:'auth-fixture-2'};const calls:string[]=[];const fetcher=async(url:any)=>{calls.push(String(url));return String(url).includes('deepseek')?new Response('',{status:401}):Response.json({choices:[{message:{content:JSON.stringify(valid())}}]});};await analyzeAutomatically(input(),{},{language:'en',env,fetcher});await analyzeAutomatically(input(),{},{language:'en',env,fetcher});expect(calls.filter(u=>u.includes('deepseek'))).toHaveLength(1);expect(calls.filter(u=>u.includes('dashscope'))).toHaveLength(2);});
it('short actual comments can be quoted exactly without making the model contract impossible',()=>{const short=[{...input()[0]!,raw_evidence:'👍'}];const data=valid();data.classifications[0]!.quote='👍';expect(validateModelAnalysis(data,short).classifications[0]?.quote).toBe('👍');});

it('invalid or illustrative inputs fail before provider health is changed or requests are sent',async()=>{const fetcher=vi.fn();await expect(analyzeAutomatically(createSampleWorkspace().signals,{}, {env:{DEEPSEEK_API_KEY:'bad-input-test'},fetcher})).rejects.toThrow('illustrative');expect(fetcher).not.toHaveBeenCalled();});
