import { summarizeVideo, keyFindings, jointKindLabel, type JointAnalysis, type JointComparison, type VideoStudyInput, type createProductReport } from '@gaplens/core';
import type { EvidenceSignal } from '@gaplens/types';
export interface BriefFinding { title:string; why:string; action:string; evidence:{quote:string;url:string;label:string}[]; kind?:string; transcript?:{quote:string;time:string;url:string}[]; limits?:string; }
export interface BriefDocument { title:string; language:'en'|'zh'; mode:string; source:string; coverage:string; stats:{label:string;value:string}[]; findings:BriefFinding[]; caveat:string; model?:string; aiReviewed?:number; scope?:string; }
export type Recommendation={title:string;rationale:string;next_step:string;evidence_ids:string[]};
const excerpt=(text:string,max=260)=>text.length>max?text.slice(0,max).trimEnd()+'…':text;
const evidence=(s:EvidenceSignal,sample:boolean)=>({quote:excerpt(s.raw_evidence),url:sample?'':s.source_url,label:s.author_id||s.source});
export function creatorBrief(input:VideoStudyInput,language:'en'|'zh',t:(s:string)=>string,ai?:{model:string;reviewed:number;recommendations:Recommendation[]},joint?:JointAnalysis|null):BriefDocument {
 if(joint&&!input.sample&&joint.language===language)return jointBrief(input,joint);
 const summary=summarizeVideo(input),zh=language==='zh';
 const byId=new Map(summary.audience.map(s=>[s.id,s]));
 const hasAI=!input.sample&&!!ai&&ai.reviewed>0;
 const valid=hasAI?ai.recommendations.filter(r=>r.evidence_ids.length>0&&r.evidence_ids.every(id=>byId.has(id))):[];
 const findings=hasAI?valid.slice(0,3).map(r=>({title:r.title,why:r.rationale,action:r.next_step,evidence:[evidence(byId.get(r.evidence_ids[0]!)!,false)]})):summary.problems.slice(0,3).map(p=>({title:t(p.title),why:`${p.evidence.length} / ${summary.audience.length} `+(zh?'条观众评论与此主题相关。':'audience comments match this theme.'),action:t(p.action)+' '+t(p.test),evidence:p.evidence.slice(0,1).map(s=>evidence(s,input.sample))}));
 return {title:input.name,language,mode:input.sample?(zh?'虚构演示':'Illustrative demo'):hasAI?(zh?'AI 评论分析':'AI comment analysis'):(zh?'规则分析初稿':'Rule-based draft'),source:input.sample?'':input.post.url,coverage:t(input.coverage),stats:[{label:zh?'观众样本':'Audience sample',value:String(summary.audience.length)},{label:zh?'观众提问':'Questions',value:String(summary.insight.behaviors.questions.length)},{label:zh?'内容请求':'Content requests',value:String(summary.insight.behaviors.requests.length)}],findings,model:hasAI?ai.model:undefined,aiReviewed:hasAI?ai.reviewed:undefined,caveat:input.sample?(zh?'评论为虚构示例，不能用作真实市场结论。':'Invented comments for demonstration; not market findings.'):(zh?'基于已捕获样本；提议的缺口需核对原视频。评论不代表完整受众或留存表现。':'Based on the captured sample. Check proposed gaps against the video. Comments do not establish audience-wide demand or retention.')};
}
export function productBrief(report:ReturnType<typeof createProductReport>,language:'en'|'zh',ai?:{model:string;reviewed:number;recommendations:Recommendation[]}):BriefDocument {
 const zh=language==='zh';
 const brief:BriefDocument={title:report.product.name,language,mode:report.sample?(zh?'虚构演示':'Illustrative demo'):(zh?'产品研究初稿':'Product research draft'),source:report.sample?'':report.product.feedback_url||report.product.website,coverage:zh?'来自当前保存的评论样本，按主题归组。':'Current saved feedback sample, grouped by theme.',stats:[{label:zh?'原文记录':'Source records',value:String(report.records.length)},{label:zh?'来源内作者':'Source-scoped authors',value:String(report.stats.authors)},{label:zh?'平台':'Platforms',value:String(report.sources.length)}],findings:report.clusters.slice(0,3).map(c=>({title:c.title,why:c.action,action:c.mvp+' '+c.test,evidence:c.evidence.slice(0,1).map(s=>evidence(s,report.sample))})),caveat:report.sample?(zh?'虚构示例；不是真实需求验证。':'Illustrative evidence, not validated market demand.'):(zh?'规则分析初稿。付费表达不等于成交；历史讨论不能证明当前需求。':'Rule-based draft. Payment expressions are not purchases; historical discussion does not establish current demand.')};
 if(!report.sample&&ai&&ai.reviewed>0&&ai.reviewed<=report.records.length){
  const byId=new Map(report.records.filter(s=>s.provenance!=='sample'&&s.author_role!=='creator').map(s=>[s.id,s]));
  brief.mode=zh?'AI 产品建议':'AI product advice';brief.model=ai.model;brief.aiReviewed=ai.reviewed;
  brief.findings=ai.recommendations.filter(r=>r.evidence_ids.length>0&&r.evidence_ids.every(id=>byId.has(id))).slice(0,3).map(r=>({title:r.title,why:r.rationale,action:r.next_step,evidence:r.evidence_ids.slice(0,1).map(id=>evidence(byId.get(id)!,false))}));
  brief.caveat=zh?'AI 建议是基于评论的待验证假设，不代表已复核结论、市场规模或实际成交。':'AI suggestions are hypotheses to validate, not reviewed conclusions, market size or actual purchases.';
 }
 return brief;
}
export function comparisonBrief(left:VideoStudyInput,right:VideoStudyInput,language:'en'|'zh',t:(s:string)=>string):BriefDocument {
 const a=creatorBrief(left,language,t),b=creatorBrief(right,language,t),zh=language==='zh';
 return {title:zh?'两个视频：观众需求对比':'Two videos: audience needs',language,mode:left.sample||right.sample?(zh?'含虚构演示样本':'Includes illustrative evidence'):(zh?'评论样本对比':'Comment sample comparison'),source:'',coverage:`A: ${left.name}\nB: ${right.name}`,stats:[{label:zh?'视频 A 样本':'Video A sample',value:a.stats[0]!.value},{label:zh?'视频 B 样本':'Video B sample',value:b.stats[0]!.value}],findings:[...a.findings.slice(0,1).map(f=>({...f,title:'A · '+f.title})),...b.findings.slice(0,1).map(f=>({...f,title:'B · '+f.title}))],caveat:zh?'两个样本分别统计。不能推断视频质量胜负或因果效果。':'Samples are counted separately. This does not establish a quality winner or causal effects.'};
}

export const requiresUnicodeFont=(brief:BriefDocument)=>brief.language==='zh'||/[\u0300-\u1fff\u2e80-\uffff]/.test(JSON.stringify(brief));

/** The joint (transcript + comment) brief carries exactly the key findings, counts and sources shown on the page. */
export function jointBrief(input:VideoStudyInput,joint:JointAnalysis):BriefDocument{
 const zh=joint.language==='zh',m=joint.materials,coverage=m.transcript_coverage;
 const findings=keyFindings(joint).map(f=>({title:f.title,why:f.problem,kind:jointKindLabel(f.kind,coverage,joint.language),
  action:(zh?'改什么：':'What: ')+f.what+'\n'+(zh?'怎么做：':'How: ')+f.how,
  evidence:f.comments.slice(0,2).map(c=>({quote:excerpt(c.quote,220),url:c.url,label:c.author||''})),
  transcript:f.transcript.slice(0,2).map(t=>({quote:excerpt(t.quote,200),time:t.time,url:t.url})),limits:f.limits}));
 return {title:input.name,language:joint.language,mode:zh?'逐字稿 + 评论联合分析':'Transcript + comment analysis',source:input.post.url,
  coverage:(zh?`实际使用：逐字稿“${m.transcript_label}”（${coverage==='full'?'完整':'节选'}，${m.segments} 段${m.transcript_truncated?'，过长已截断':''}）；观众评论 ${m.comments_used} / ${m.comments_total} 条；标题与简介仅作背景。`
   :`Used: transcript "${m.transcript_label}" (${coverage==='full'?'complete':'excerpt'}, ${m.segments} segments${m.transcript_truncated?', shortened to fit':''}); ${m.comments_used} of ${m.comments_total} audience comments; title and description as background only.`),
  stats:[{label:zh?'分析的评论':'Comments analyzed',value:String(m.comments_used)},{label:zh?'逐字稿':'Transcript',value:coverage==='full'?(zh?'完整':'Full'):(zh?'节选':'Excerpt')},{label:zh?'核验后的发现':'Verified findings',value:String(joint.findings.length)}],
  findings,model:joint.model,scope:zh?'分析范围：逐字稿文字 + 观众评论。未分析画面、剪辑和声音。':'Scope: transcript text + audience comments. The picture, editing and sound were not analyzed.',
  caveat:joint.status==='no_findings'?(zh?'没有发现同时通过引文核对和支持度复核，因此不给出改动建议。':'No finding passed both the quote check and the support check, so no change is recommended.')
   :(zh?`引文已逐字核对，并经第二轮支持度复核。评论样本不代表全部观众，也不能说明留存或增长效果。`:`Quotes were matched character by character and checked for support in a second pass. Comments are a sample, not all viewers, and say nothing about retention or growth.`)};
}
export function jointComparisonBrief(left:VideoStudyInput,right:VideoStudyInput,a:JointAnalysis,b:JointAnalysis,c:JointComparison):BriefDocument{
 const zh=c.language==='zh';const find=(x:JointAnalysis,id:string)=>x.findings.find(f=>f.id===id);
 const findings:BriefFinding[]=c.shared.slice(0,3).map(s=>{const fa=s.a.map(id=>find(a,id)).filter(Boolean),fb=s.b.map(id=>find(b,id)).filter(Boolean);
  return {title:s.need,why:(zh?'覆盖差异：':'Coverage difference: ')+s.difference,action:(zh?'可借鉴：':'Borrow: ')+s.borrow,
   evidence:[...fa.slice(0,1).map(f=>({quote:'A · '+excerpt(f!.comments[0]!.quote,180),url:f!.comments[0]!.url,label:'A'})),...fb.slice(0,1).map(f=>({quote:'B · '+excerpt(f!.comments[0]!.quote,180),url:f!.comments[0]!.url,label:'B'}))],
   transcript:[...fa.flatMap(f=>f!.transcript.slice(0,1).map(t=>({quote:'A · '+excerpt(t.quote,160),time:t.time,url:t.url}))),...fb.flatMap(f=>f!.transcript.slice(0,1).map(t=>({quote:'B · '+excerpt(t.quote,160),time:t.time,url:t.url})))].slice(0,2)};});
 return {title:zh?'两个视频：内容与观众需求对比':'Two videos: content and audience needs',language:c.language,mode:zh?'逐字稿 + 评论联合对比':'Transcript + comment comparison',source:'',
  coverage:`A: ${left.name} — ${a.materials.comments_used} ${zh?'条评论，逐字稿':'comments, transcript'} ${a.materials.transcript_coverage}\nB: ${right.name} — ${b.materials.comments_used} ${zh?'条评论，逐字稿':'comments, transcript'} ${b.materials.transcript_coverage}`,
  stats:[{label:zh?'A 核验发现':'A verified findings',value:String(a.findings.length)},{label:zh?'B 核验发现':'B verified findings',value:String(b.findings.length)},{label:zh?'共同需求':'Shared needs',value:String(c.shared.length)}],
  findings,model:c.model,scope:zh?'分析范围：逐字稿文字 + 观众评论。未分析画面、剪辑和声音。':'Scope: transcript text + audience comments. The picture, editing and sound were not analyzed.',
  caveat:zh?'两侧评论是规模不同的独立样本。不判断哪个视频更好，也不推断留存或增长效果。':'The two comment samples are separate and differ in size. This does not show which video is better or infer retention or growth.'};
}
