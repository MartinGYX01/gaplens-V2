import {createProductReport} from '@gaplens/core';
import type {Workspace,EvidenceSignal} from '@gaplens/types';
import {useLocale} from './i18n';
import {EvidenceCitations} from './CommentSpecimen';
import {PdfExportButton} from './PdfExportButton';
import {productBrief} from './pdf-brief';
export interface ProductAIState {
 model:string;reviewed:number;busy:boolean;message:string;available:boolean;
 recommendations:{title:string;rationale:string;next_step:string;evidence_ids:string[]}[];
 onGenerate:()=>void;onCancel:()=>void;onChoose:()=>void;
}
export function ProductAdvice({workspace,activeId,ai,onEvidence}:{workspace:Workspace;activeId?:string;ai?:ProductAIState;onEvidence:(id:string)=>void}){
 const {language,t}=useLocale(),zh=language==='zh';
 const product=workspace.competitors.find(p=>p.id===activeId)||workspace.competitors[0];
 if(!product)return null;
 const report=createProductReport(product,workspace.signals,language),real=report.records.filter(s=>s.provenance!=='sample'&&s.author_role!=='creator');
 const completed=!!ai&&ai.reviewed>0;
 const findings=completed?ai.recommendations.map(r=>({title:r.title,why:r.rationale,action:r.next_step,evidence:r.evidence_ids.map(id=>report.records.find(s=>s.id===id)).filter((s):s is EvidenceSignal=>!!s)})):report.clusters.slice(0,3).map(c=>({title:c.title,why:c.action,action:c.mvp+' '+c.test,evidence:c.evidence}));
 const brief=()=>productBrief(report,language,completed?ai:undefined);
 return <section id="product-ai-advice" className="product-advice" aria-busy={ai?.busy}>
  <div className="report-section-heading"><div><h3>{completed?(zh?'AI 产品建议':'AI product advice'):(zh?'产品假设初稿':'Product hypotheses')}</h3><p>{completed?`${ai.model} · ${ai.reviewed} ${zh?'条真实评论已分析':'source comments reviewed'}`:(zh?'已捕获评论可直接用于生成假设，无需手动关联 Gap。以下为待验证草稿，不代表人工复核结论。':'Captured comments can inform hypotheses without manually linking gaps. These are drafts to validate, not reviewed conclusions.')}</p></div>
   <div className="product-advice-actions">{ai&&<button className="s-primary" disabled={ai.busy||!real.length} onClick={ai.available?ai.onGenerate:ai.onChoose}>{ai.busy?(zh?'正在分析产品评论…':'Analyzing product feedback…'):ai.available?(completed?(zh?'重新生成 AI 产品建议':'Regenerate AI product advice'):(zh?'生成 AI 产品建议':'Generate AI product advice')):(zh?'选择 AI 模型':'Choose an AI model')}</button>}{ai?.busy&&<button onClick={ai.onCancel}>{zh?'取消':'Cancel'}</button>}<PdfExportButton disabled={!!ai?.busy||!report.records.length} brief={brief}/></div>
  </div>
  {ai?.message&&<p role="status" className="s-notice">{t(ai.message)}</p>}
  {!report.records.length&&<p>{zh?'先添加这个产品的评论，即可在这里生成建议。':'Add comments for this product to generate advice here.'}</p>}
  {report.sample&&<p className="s-notice">{zh?'虚构演示样本：仅展示流程，不会发送给 AI。':'Illustrative sample: for demonstration only; it is not sent to AI.'}</p>}
  {completed&&!findings.length&&<p role="status">{zh?'AI 已分析本次评论，但未找到有充分依据的产品改动；原文和规则草稿仍然保留。':'AI reviewed this sample but found no sufficiently supported product change. Originals and the rule-based report are retained.'}</p>}
  <div className="product-advice-findings">{findings.map((f,index)=><article key={index}><span className="product-advice-kind">{completed?(zh?'AI 建议 · 待验证':'AI suggestion · validate next'):report.sample?(zh?'虚构演示':'Illustrative demo'):(zh?'规则假设 · 待验证':'Rule-based hypothesis · validate next')}</span><h4>{index+1}. {f.title}</h4><p>{f.why}</p><p><strong>{zh?'下一步：':'Next step: '}</strong>{f.action}</p><EvidenceCitations records={f.evidence} onEvidence={onEvidence} limit={3}/></article>)}</div>
 </section>;
}
