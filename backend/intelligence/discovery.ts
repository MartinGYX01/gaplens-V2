import { identifyFeedbackLink } from '../../packages/core/src/source-links.ts';
import { fetchPlatform } from './collectors.ts';
import { normalizePlatformRecords } from '../../packages/adapters/src/evidence-import.ts';
import type { Competitor, Source } from '@gaplens/types';
export async function discoverFeedback(product: Pick<Competitor,'name'|'website'|'category'>, sourceUrl = '', options: {fetcher?:typeof fetch;env?:Record<string,string|undefined>} = {}) {
  if (!product || typeof product.name !== 'string' || !product.name.trim() || product.name.length>100) throw new Error('需要产品名称。');
  const website=new URL(product.website); if(website.protocol!=='https:')throw new Error('需要 HTTPS 产品网址。');
  const fetcher=options.fetcher||fetch;
  const searches: {source:Source;status:string;url?:string;detail:string}[]=[];
  const batches: {source:Source;records:ReturnType<typeof normalizePlatformRecords>}[]=[];
  const collect=async(source:Source,url:string)=>{try{const batch=await fetchPlatform(source,url,options);const records=normalizePlatformRecords(source,batch.payload);batches.push({source,records});searches.push({source,status:'collected',url,detail:batch.coverage});}catch(e){searches.push({source,status:'failed',url,detail:e instanceof Error?e.message:'Request failed'});}};
  const websiteLink=identifyFeedbackLink(product.website);
  const effectiveSource=sourceUrl || (product as Competitor).feedback_url || (websiteLink.mode!=='website'?product.website:'');
  const knownRepo=website.hostname.replace(/^www\./,'')==='b3log.org' && /^\/siyuan(?:\/|$)/.test(website.pathname) ? 'https://github.com/siyuan-note/siyuan/issues' : '';
  if(effectiveSource){const link=identifyFeedbackLink(effectiveSource);if(link.mode==='paste')searches.push({source:link.source,status:'manual_required',url:effectiveSource,detail:'已识别平台，但尚未接入链接评论采集。请在当前报告粘贴原文，或导入平台 JSON；没有向其他平台搜索。'});else await collect(link.source,effectiveSource);}

  else if(knownRepo)await collect('GitHub',knownRepo);
  else if(website.hostname==='github.com')await collect('GitHub',product.website);
  else if(website.hostname==='apps.apple.com')await collect('App Store',product.website);
  else {
    // Search only public fixed API hosts. Never fetch a user-supplied product host.
    try {
      const response=await fetcher(`https://api.github.com/search/repositories?q=${encodeURIComponent(((website.pathname.split('/').filter(Boolean).find(s=>/^[a-zA-Z][\w-]+$/.test(s))) || product.name)+' in:name')}&per_page=5&sort=stars`,{redirect:'manual',signal:AbortSignal.timeout(12000),headers:{Accept:'application/vnd.github+json','User-Agent':'GapLens-Research'}});
      if(!response.ok)throw new Error(`GitHub HTTP ${response.status}`);
      const body=await response.json() as any;
      const norm=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      const host=(s:string)=>{try{return new URL(s).hostname.replace(/^www\./,'');}catch{return '';}};
      const official=(body.items||[]).find((r:any)=>norm(r.name)===norm(product.name)&&r.homepage&&host(r.homepage)===host(product.website)&&/^https:\/\/github.com\/[\w.-]+\/[\w.-]+$/.test(r.html_url));
      if(official)await collect('GitHub',official.html_url+'/issues');
      else searches.push({source:'GitHub',status:'unmatched',detail:'未找到官网域名一致的仓库；未将同名项目归属给该产品。'});
    }catch(e){searches.push({source:'GitHub',status:'failed',detail:e instanceof Error?e.message:'Search failed'});}
  }
  return {batches,searches,generated_at:new Date().toISOString()};
}
