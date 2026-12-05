// @vitest-environment node
// Regressions for the public collection boundary, source invalidation and exported evidence.
import {it,expect,vi,afterEach} from 'vitest';
import {writeFile, readFile} from 'node:fs/promises';
import {recordsToSignals,createPastedRecord} from '@gaplens/adapters';
import {jointFingerprint,jointMaterials,runJointAnalysis,verifyJointAnalysis,type VideoStudyInput,type CreatorTranscript} from '@gaplens/core';
import worker from '../deploy/worker';
import {PDFDocument, PDFName, PDFDict, PDFString} from 'pdf-lib';
import {renderBriefPdf} from '../apps/extension/src/pdf-render';
const url='https://www.youtube.com/watch?v=aaaaaaaaaaa';
afterEach(()=>vi.unstubAllGlobals());
it('fails closed for public collection when durable quota binding is missing',async()=>{
 let official=0;
 vi.stubGlobal('fetch',vi.fn(async(input:any)=>{
  const u=String(input);
  if(u.startsWith('https://www.googleapis.com/')){official++;return Response.json({items:[]});}
  return Response.json({title:'Test video',author_name:'Creator'});
 }));
 const statuses=[];
 for(let i=0;i<25;i++){
  const r=await worker.fetch(new Request('https://review.example/api/social/research',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url})}),{ASSETS:{fetch:async()=>new Response('asset')},YOUTUBE_API_KEY:'fake-review-key'});
  statuses.push(r.status);
 }
 expect(statuses.every(s=>s===503)).toBe(true);expect(official).toBe(0);
});
it('invalidates saved findings when transcript text changes without metadata changes',async()=>{
 const input:VideoStudyInput={id:'a',name:'Tutorial',sample:false,coverage:'Supplied comments',post:{platform:'YouTube',url,title:'Tutorial',creator:'Author',description:''},signals:recordsToSignals('YouTube',[createPastedRecord('How can I deploy this app online?',url)],'a','manual')};
 const t:CreatorTranscript={url,coverage:'full',origin:'upload',label:'Transcript',saved_at:'2026-12-05T00:00:00.000Z',segments:[{start:0,end:10,text:'Welcome to this tutorial.'},{start:10,end:30,text:'We stop after creating the local app.'}]};
 const id=input.signals[0]!.id;
 const draft={findings:[{kind:'unaddressed',title:'Deployment needs an answer',problem:'The transcript does not explain deployment.',what:'Add a deployment guide',why:'A viewer asks about deployment.',how:'Explain the deployment steps.',limits:'Check the footage too.',comment_quotes:[{id,quote:'deploy this app online'}],transcript_quotes:[]}],excluded:[]};
 const result=await runJointAnalysis(jointMaterials(input,t),async(_i,_d,_s,step)=>step==='draft'?draft:{verdicts:[{finding:'f1',comments:[{id,verdict:'supports'}],transcript:[]}]},{language:'en',model:'mock-review',fingerprint:jointFingerprint(input,t,'en')});
 expect(verifyJointAnalysis(result,input,t,'en')).not.toBeNull();
 for(const patch of [{comments_used:999},{transcript_coverage:'excerpt'}]) {
  const tampered=structuredClone(result);Object.assign(tampered.materials,patch);
  expect(verifyJointAnalysis(tampered,input,t,'en')).toBeNull();
 }
 const bad=structuredClone(result);bad.findings[0]!.comments[0]!.url='https://malicious.example';
 expect(verifyJointAnalysis(bad,input,t,'en')).toBeNull();
 const changed={...t,segments:[t.segments[0]!,{start:10,end:30,text:'Deploy the app online by publishing it to your hosting provider.'}]};
 expect(result.findings).toHaveLength(1);expect(jointFingerprint(input,t,'en')).not.toBe(jointFingerprint(input,changed,'en'));
 expect(verifyJointAnalysis(result,input,changed,'en')).toBeNull();
});
it('exports PDF evidence pair for external text/link inspection',async()=>{
 const bytes=await renderBriefPdf({title:'Comparison audit fixture',language:'en',mode:'Joint comparison',source:'',coverage:'A and B source evidence',stats:[],findings:[{title:'Shared audience need',why:'Both sides request clearer setup.',action:'Clarify setup.',evidence:[{quote:'ALPHA_SIDE_A_COMMENT',url:url+'&lc=alpha',label:'A'},{quote:'BRAVO_SIDE_B_COMMENT',url:'https://www.youtube.com/watch?v=bbbbbbbbbbb&lc=bravo',label:'B'}],transcript:[]}],caveat:'Synthetic review fixture, not a real audience report.'});
 await writeFile('/tmp/gaplens-fixed-comparison-evidence.pdf',bytes);
 const pdf=await PDFDocument.load(bytes);
 const uris=pdf.getPages().flatMap(p=>p.node.Annots()?.asArray().map(ref=>{
  const annot=pdf.context.lookup(ref,PDFDict);const action=pdf.context.lookup(annot.get(PDFName.of('A')),PDFDict);
  return (action.get(PDFName.of('URI')) as PDFString).decodeText();
 })||[]);
 expect(uris).toContain(url+'&lc=alpha');
 expect(uris).toContain('https://www.youtube.com/watch?v=bbbbbbbbbbb&lc=bravo');
 const zh=await renderBriefPdf({title:'两个视频：内容与观众需求对比',language:'zh',mode:'逐字稿 + 评论联合对比',source:'',coverage:'A：视频一，B：视频二；评论为合成验证样例。',stats:[],findings:[{title:'两侧观众都希望看到完整步骤',why:'观众需要更清楚的配置说明。',action:'下一支视频演示完整流程，并提供检查清单。',evidence:[{quote:'A · 请把完整操作步骤演示一遍。',url:url+'&lc=alpha',label:'A'},{quote:'B · 希望补充安装配置过程。',url:'https://www.youtube.com/watch?v=bbbbbbbbbbb&lc=bravo',label:'B'}],transcript:[]}],caveat:'仅用于排版与证据导出验证，不是真实用户报告。'},await readFile('apps/extension/src/assets/fonts/GapLensSansSC-Regular.ttf'));
 await writeFile('/tmp/gaplens-fixed-comparison-evidence-zh.pdf',zh);
 expect((await PDFDocument.load(zh)).getPageCount()).toBeLessThanOrEqual(2);

});
