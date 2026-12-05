import { expect, it } from 'vitest';
import { creatorBrief } from '../apps/extension/src/pdf-brief';
import { exampleStudy } from '../apps/extension/src/studio-examples';
const d=exampleStudy('creator-tutorial');
const input={id:d.product.id,name:d.product.name,post:d.study.post,signals:d.signals,sample:true,coverage:d.study.coverage};
it('exports a compact, explicitly illustrative brief with one evidence excerpt per finding',()=>{
 const brief=creatorBrief(input,'en',s=>s);
 expect(brief.mode).toBe('Illustrative demo');
 expect(brief.findings.length).toBeLessThanOrEqual(3);
 expect(brief.stats[0]?.value).toBe('60');
 expect(brief.findings[0]?.evidence.length).toBeGreaterThan(0);
 expect(brief.findings.flatMap(f=>f.evidence)).toHaveLength(brief.findings.length);
 expect(brief.findings.every(f=>f.evidence.every(e=>input.signals.some(s=>s.raw_evidence.startsWith(e.quote.replace(/…$/,'')))))).toBe(true);
});
it('retains verified AI recommendations and original citations while rejecting unknown evidence',()=>{
 const live={...input,sample:false,signals:input.signals.map(s=>({...s,provenance:'connector' as const}))};
 const good={title:'Show the mobile layout',rationale:'Viewers request a mobile example.',next_step:'Check the original, then show the mobile layout.',evidence_ids:[live.signals[0]!.id]};
 const brief=creatorBrief(live,'zh',s=>s,{model:'Test AI',reviewed:12,recommendations:[good,{...good,title:'Invented',evidence_ids:['unknown']}]});
 expect(brief.aiReviewed).toBe(12);
 expect(brief.findings.map(f=>f.title)).toEqual(['Show the mobile layout']);
 expect(brief.findings[0]?.evidence[0]?.quote).toBe(live.signals[0]!.raw_evidence);
 expect(brief.mode).toContain('AI');
});

it('the product toolbar PDF includes the verified product AI advice rather than silently reverting to rules',async()=>{
 const {createProductReport,createSampleWorkspace}=await import('@gaplens/core');
 const {productBrief}=await import('../apps/extension/src/pdf-brief');
 const w=createSampleWorkspace(),p=w.competitors[0]!,s={...w.signals[0]!,provenance:'connector' as const};
 const report=createProductReport(p,[s],'zh');
 const brief=productBrief(report,'zh',{model:'Product AI',reviewed:1,recommendations:[{title:'Validate an export checker',rationale:'The source describes a workaround.',next_step:'Check the original workflow and test with one user.',evidence_ids:[s.id]}]});
 expect(brief.mode).toContain('AI');expect(brief.model).toBe('Product AI');expect(brief.findings[0]?.title).toBe('Validate an export checker');expect(brief.findings[0]?.evidence[0]?.quote).toBe(s.raw_evidence);
});
