import type {EvidenceSignal} from '@gaplens/types';
import {createCreatorInsights} from './creator-insights';
import {canonicalVideoUrl,type VideoStudyInput} from './video-comparison';

export interface CreatorProfile {audience:string;goal:string;minutes:number;equipment:'screen'|'phone'|'studio'}
export interface TranscriptSegment {start:number|null;end:number|null;text:string}
export interface CreatorTranscript {url:string;segments:TranscriptSegment[];coverage:'full'|'excerpt';origin:'upload'|'public'|'sample';label:string;saved_at:string}
export type CoverageState='pending'|'covered'|'partial'|'not_found';
export interface CoverageFinding {reviewer?:'ai'|'manual'|'sample';topic_id:string;state:CoverageState;reason:string;evidence_ids:string[];segments:number[];brief?:{title:string;hook:string;steps:string[];check:string}}
export interface CreatorTask {id:string;study_url:string;study_name:string;topic_id:string;title:string;evidence_ids:string[];baseline_count:number;baseline_total:number;sample:boolean;status:'planned'|'published'|'reviewed';followup_url:string;created_at:string}
export interface CreatorAudit {fingerprint:string;findings:CoverageFinding[];method:'ai'|'manual'|'sample';model:string}
export interface CreatorWorkflowState {version:1;profile:CreatorProfile;transcripts:Record<string,CreatorTranscript>;tasks:CreatorTask[];audits:Record<string,CreatorAudit>}
export const defaultCreatorProfile:CreatorProfile={audience:'',goal:'',minutes:30,equipment:'screen'};
export const emptyCreatorWorkflow=():CreatorWorkflowState=>({version:1,profile:{...defaultCreatorProfile},transcripts:{},tasks:[],audits:{}});
const isObject=(x:unknown):x is Record<string,any>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const short=(x:unknown,n=500):x is string=>typeof x==='string'&&x.length<=n;
const sourceUrl=(x:unknown):x is string=>{if(!short(x,2000))return false;try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
export function validCreatorProfile(x:unknown):x is CreatorProfile{return isObject(x)&&short(x.audience,180)&&short(x.goal,240)&&[15,30,60,120].includes(x.minutes)&&['screen','phone','studio'].includes(x.equipment);}
const decode=(x:string)=>x.replace(/<[^>]*>/g,'').replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g,v=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&nbsp;':' '}[v]!)).replace(/[ \t]+/g,' ').trim();
export function transcriptSeconds(value:string){const parts=value.replace(',','.').split(':').map(Number);if(parts.length<2||parts.length>3||parts.some(n=>!Number.isFinite(n)||n<0)||parts.slice(1).some(n=>n>=60))return null;return parts.reduce((a,n)=>a*60+n,0);}
export function parseCreatorTranscript(raw:string):TranscriptSegment[]{
 if(!raw.trim()||raw.length>250000)throw Error('Add a transcript between 1 and 250,000 characters.');
 const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),segments:TranscriptSegment[]=[];
 const lines=text.split('\n');
 for(let i=0;i<lines.length;i++){
  const line=lines[i]!.trim();if(!line||/^WEBVTT|^NOTE(?: |$)|^STYLE$|^REGION$/.test(line))continue;
  const range=line.match(/^(\d{1,3}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,3}:\d{2}(?::\d{2})?[.,]\d{1,3})/);
  if(range){const start=transcriptSeconds(range[1]!),end=transcriptSeconds(range[2]!);if(start===null||end===null||end<=start)throw Error('A subtitle timestamp is invalid. Check the SRT or VTT file.');const content:string[]=[];while(i+1<lines.length&&lines[i+1]!.trim()&&!lines[i+1]!.includes('-->'))content.push(lines[++i]!);const body=decode(content.join(' '));if(body)segments.push({start,end,text:body});continue;}
  if(/^\d+$/.test(line)&&lines[i+1]?.includes('-->'))continue;
  if(line.includes('-->'))throw Error('A subtitle timestamp is invalid. Check the SRT or VTT file.');
  const timed=line.match(/^(\d{1,3}:\d{2}(?::\d{2})?)(?:\s+(.+))?$/);
  if(timed){const start=transcriptSeconds(timed[1]!);if(start===null)throw Error('A subtitle timestamp is invalid. Check the SRT or VTT file.');const next=lines[i+1]?.trim()||'';const body=timed[2]||(!/^\d{1,3}:\d{2}(?::\d{2})?(?:\s|$)/.test(next)?lines[++i]||'':'');if(decode(body))segments.push({start,end:null,text:decode(body)});continue;}
  const body=decode(line);if(body)segments.push({start:null,end:null,text:body});
 }
 if(!segments.length||segments.length>2000)throw Error('Use a transcript with 1–2,000 readable segments.');
 if(segments.some((s,i)=>s.start!==null&&segments[i-1]?.start!==null&&segments[i-1]?.start!==undefined&&s.start<segments[i-1]!.start!))throw Error('Subtitle timestamps must be in order.');
 return segments.filter((s,i)=>!i||s.text!==segments[i-1]!.text||s.start!==segments[i-1]!.start);
}
export function validCreatorTranscript(x:unknown):x is CreatorTranscript{
 return isObject(x)&&sourceUrl(x.url)&&['full','excerpt'].includes(x.coverage)&&['upload','public','sample'].includes(x.origin)&&short(x.label,200)&&short(x.saved_at,50)&&Number.isFinite(Date.parse(x.saved_at))&&Array.isArray(x.segments)&&x.segments.length>0&&x.segments.length<=2000&&x.segments.every((s:unknown)=>isObject(s)&&short(s.text,20000)&&!!s.text.trim()&&(s.start===null||typeof s.start==='number'&&Number.isFinite(s.start)&&s.start>=0&&s.start<=86400)&&(s.end===null||typeof s.end==='number'&&Number.isFinite(s.end)&&s.start!==null&&s.end>s.start&&s.end<=86400))&&x.segments.every((s:TranscriptSegment,i:number)=>s.start===null||!i||x.segments[i-1].start===null||s.start>=x.segments[i-1].start)&&x.segments.reduce((n:number,s:TranscriptSegment)=>n+s.text.length,0)<=250000;
}
export function parseCreatorWorkflow(value:unknown):CreatorWorkflowState{
 if(!isObject(value)||value.version!==1||!validCreatorProfile(value.profile)||!isObject(value.transcripts)||Object.keys(value.transcripts).length>20||!Array.isArray(value.tasks)||value.tasks.length>100||JSON.stringify(value).length>2000000)throw Error('Creator settings could not be read. The saved data has not been replaced.');
 for(const [url,transcript]of Object.entries(value.transcripts))if(!validCreatorTranscript(transcript)||canonicalVideoUrl(url)!==canonicalVideoUrl(transcript.url))throw Error('The transcript backup contains an invalid source.');
 const ids=new Set<string>();for(const task of value.tasks){if(!isObject(task)||!short(task.id,100)||!task.id||ids.has(task.id)||!sourceUrl(task.study_url)||!short(task.study_name,500)||!short(task.topic_id,100)||!short(task.title,500)||!Array.isArray(task.evidence_ids)||task.evidence_ids.length>500||task.evidence_ids.some((id:unknown)=>!short(id,1000))||!Number.isInteger(task.baseline_count)||!Number.isInteger(task.baseline_total)||task.baseline_count<0||task.baseline_total<task.baseline_count||typeof task.sample!=='boolean'||!['planned','published','reviewed'].includes(task.status)||(task.followup_url!==''&&!sourceUrl(task.followup_url))||!short(task.created_at,50)||!Number.isFinite(Date.parse(task.created_at)))throw Error('The action tracker backup is invalid.');ids.add(task.id);}
 const audits=value.audits||{};if(!isObject(audits)||Object.keys(audits).length>20||Object.values(audits).some(a=>!isObject(a)||!short(a.fingerprint,500000)||!Array.isArray(a.findings)||a.findings.length>6||!['ai','manual','sample'].includes(a.method)||!short(a.model,180)))throw Error('The saved coverage review is invalid.');
 return {version:1,profile:{...value.profile},transcripts:Object.fromEntries(Object.entries(value.transcripts)),tasks:value.tasks.map((x:CreatorTask)=>({...x,evidence_ids:[...x.evidence_ids]})),audits:Object.fromEntries(Object.entries(audits))};
}
export function creatorTopics(input:VideoStudyInput){return createCreatorInsights(audienceEvidence(input),input.post).clusters.slice(0,6);}
const keywords:Record<string,RegExp>={setup:/install|environment|virtualenv|venv|pip\b|conda|windows|macos|安装|虚拟环境|配置/i,mobile:/mobile|responsive|breakpoint|small screen|移动|响应式|手机/i,deployment:/deploy|publish|hosting|public url|部署|上线|托管/i,resources:/download|github|source code|starter file|repository|下载|源码|文件/i,examples:/example|step|intermediate|beginner|示例|步骤|新手/i,pacing:/chapter|timestamp|slow|speed|章节|时间戳|节奏/i,audio:/narration|microphone|music|配乐|麦克风|人声/i,'sound-demo':/audio sample|speaker test|sound test|audio comparison|音质测试|音频对比/i,captions:/caption|subtitle|font|text size|字幕|字体/i,comparison:/compare|comparison|versus|比较|对比/i};
export function transcriptCandidates(topicId:string,transcript?:CreatorTranscript){if(!transcript)return [];const re=keywords[topicId];return transcript.segments.map((segment,index)=>({segment,index})).filter(({segment})=>re?.test(segment.text)).slice(0,4);}
export function timestampLabel(seconds:number|null){if(seconds===null)return '';const v=Math.floor(seconds);return (v>=3600?Math.floor(v/3600)+':':'')+String(Math.floor(v/60)%60).padStart(2,'0')+':'+String(v%60).padStart(2,'0');}
export function transcriptLink(url:string,start:number|null){const canonical=canonicalVideoUrl(url);if(start===null)return canonical;try{const u=new URL(canonical);if(u.hostname==='www.youtube.com'&&u.pathname==='/watch')u.searchParams.set('t',Math.floor(start)+'s');return u.href;}catch{return canonical;}}
export function validateCoverageFindings(value:unknown,input:VideoStudyInput,transcript:CreatorTranscript):CoverageFinding[]{
 if(!Array.isArray(value)||value.length>6)throw Error('AI returned an invalid coverage audit.');
 const topics=creatorTopics(input),seen=new Set<string>();
 return value.map(v=>{const topic=topics.find(t=>t.id===v?.topic_id);if(!isObject(v)||!topic||seen.has(v.topic_id)||!['pending','covered','partial','not_found'].includes(v.state)||!short(v.reason,1200)||!v.reason.trim()||!Array.isArray(v.evidence_ids)||!v.evidence_ids.length||v.evidence_ids.length>8||v.evidence_ids.some((id:unknown)=>!topic.pain.some(e=>e.id===id))||!Array.isArray(v.segments)||v.segments.length>6||v.segments.some((i:unknown)=>!Number.isInteger(i)||Number(i)<0||Number(i)>=transcript.segments.length)||(['covered','partial'].includes(v.state)&&!v.segments.length)||(v.state==='not_found'&&transcript.coverage!=='full'))throw Error('AI coverage could not be verified against the supplied comments and transcript.');
  let brief:CoverageFinding['brief'];if(v.brief!==undefined){const b=v.brief;if(!isObject(b)||!short(b.title,180)||!b.title.trim()||!short(b.hook,500)||!short(b.check,600)||!Array.isArray(b.steps)||b.steps.length<1||b.steps.length>5||b.steps.some((s:unknown)=>!short(s,500))||/https?:\/\/|www\./i.test(JSON.stringify(b)))throw Error('AI returned an invalid production brief.');brief={title:b.title,hook:b.hook,steps:[...b.steps],check:b.check};}
  seen.add(v.topic_id);return {topic_id:v.topic_id,state:v.state,reason:v.reason,...(['ai','manual','sample'].includes(v.reviewer)?{reviewer:v.reviewer}:{}),evidence_ids:[...new Set(v.evidence_ids)] as string[],segments:[...new Set(v.segments)] as number[],...(brief?{brief}:{})};});
}
export function creatorFingerprint(input:VideoStudyInput,transcript:CreatorTranscript|undefined,profile:CreatorProfile){return JSON.stringify({url:canonicalVideoUrl(input.post.url),comments:input.signals.map(s=>[s.id,s.raw_evidence,s.author_role]),transcript,profile});}
export function followupComparison(task:CreatorTask,followup?:VideoStudyInput){
 // Actions from a joint (transcript + comment) analysis have no rule-based topic to recount in a follow-up sample.
 if(task.topic_id.startsWith('joint:'))return null;
 if(!followup||canonicalVideoUrl(followup.post.url)===canonicalVideoUrl(task.study_url)||followup.sample!==task.sample)return null;
 const audience=audienceEvidence(followup);if(!audience.length)return null;
 const match=creatorTopics(followup).find(t=>t.id===task.topic_id)?.pain.length||0;
 return {before:task.baseline_count,beforeTotal:task.baseline_total,after:match,afterTotal:audience.length,beforeRate:task.baseline_total?task.baseline_count/task.baseline_total:0,afterRate:match/audience.length};
}
export function createCreatorTask(input:VideoStudyInput,topicId:string,title:string):CreatorTask{
 const topic=creatorTopics(input).find(c=>c.id===topicId);if(!topic)throw Error('This request is no longer in the current comment sample.');
 return {id:crypto.randomUUID(),study_url:canonicalVideoUrl(input.post.url),study_name:input.name,topic_id:topicId,title,evidence_ids:topic.pain.map(e=>e.id),baseline_count:topic.pain.length,baseline_total:audienceEvidence(input).length,sample:input.sample,status:'planned',followup_url:'',created_at:new Date().toISOString()};
}
export function coverageLabels(language:'en'|'zh'):Record<CoverageState,string>{return language==='zh'?{pending:'待核对',covered:'字幕已说明',partial:'字幕部分说明',not_found:'完整字幕中未找到'}:{pending:'Needs review',covered:'Addressed in transcript',partial:'Partly addressed',not_found:'Not located in full transcript'};}
export function audienceEvidence(input:VideoStudyInput):EvidenceSignal[]{const seen=new Set<string>();return input.signals.filter(s=>s.competitor_id===input.id&&s.author_role!=='creator'&&!seen.has(s.id)&&!!seen.add(s.id));}
