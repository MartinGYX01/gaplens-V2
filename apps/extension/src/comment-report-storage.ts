import {audienceEvidence,creatorFingerprint,type CreatorProfile,type VideoStudyInput} from '@gaplens/core';
export interface CommentAIReport {generated_at?:string;model:string;reviewed:number;recommendations:{title:string;rationale:string;next_step:string;evidence_ids:string[]}[]}
export const COMMENT_REPORT_KEY='gaplens:comment-ai-reports:v1';
export const commentReportContext=(input:VideoStudyInput,profile:CreatorProfile,language:string,focus:string)=>JSON.stringify({evidence:creatorFingerprint(input,undefined,profile),post:input.post,name:input.name,language,focus});
export function validateCommentReport(value:unknown,input:VideoStudyInput):CommentAIReport{
 const v=value as CommentAIReport;const ids=new Set(audienceEvidence(input).map(s=>s.id));
 const text=(s:unknown,max:number):s is string=>typeof s==='string'&&!!s.trim()&&s.length<=max;
 if(!v||(v.generated_at!==undefined&&(typeof v.generated_at!=='string'||!Number.isFinite(Date.parse(v.generated_at))))||input.sample||!text(v.model,300)||!Number.isInteger(v.reviewed)||v.reviewed<1||v.reviewed>Math.min(30,ids.size)||!Array.isArray(v.recommendations)||v.recommendations.length>3||v.recommendations.some(r=>!r||!text(r.title,180)||!text(r.rationale,1500)||!text(r.next_step,2000)||!Array.isArray(r.evidence_ids)||!r.evidence_ids.length||r.evidence_ids.length>8||r.evidence_ids.some(id=>!ids.has(id))))throw Error('AI report could not be verified against the current comments. Your original report is retained.');
 return {...(v.generated_at?{generated_at:v.generated_at}:{}),model:v.model,reviewed:v.reviewed,recommendations:v.recommendations.map(r=>({...r,evidence_ids:[...new Set(r.evidence_ids)]}))};
}
function entries():{context:string;report:unknown}[]{try{const raw=localStorage.getItem(COMMENT_REPORT_KEY);if(!raw||raw.length>1500000)return [];const data=JSON.parse(raw);return Array.isArray(data)?data.filter(v=>v&&typeof v.context==='string'&&v.context.length<500000).slice(0,8):[];}catch{return [];}}
export function readCommentReport(context:string,input:VideoStudyInput){try{const hit=entries().find(e=>e.context===context);return hit?validateCommentReport(hit.report,input):null;}catch{return null;}}
export function saveCommentReport(context:string,report:CommentAIReport,input:VideoStudyInput){const safe=validateCommentReport(report,input),next=[{context,report:safe},...entries().filter(e=>e.context!==context)].slice(0,8);while(JSON.stringify(next).length>1500000&&next.length>1)next.pop();localStorage.setItem(COMMENT_REPORT_KEY,JSON.stringify(next));return safe;}
