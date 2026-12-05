import type {EvidenceSignal,SocialPost} from '@gaplens/types';
import {createCreatorInsights} from './creator-insights';
import type {CommentTriage} from './comment-triage';
import {safeSourceUrl} from './intelligence';

export interface VideoStudyInput {id:string;name:string;post:SocialPost;signals:EvidenceSignal[];sample:boolean;coverage:string;
 /** AI sorting of these comments, when one was made for exactly this comment set. */
 triage?:CommentTriage|null;}
const praise=/(?:\blove\b|\bgreat\b|\bhelpful\b|\buseful\b|works for me|excellent|喜欢|好用|有用|很好|清楚)/i;
const negatedPraise=/(?:not|isn.t|is not|never)\s+(?:great|helpful|useful|excellent)|不好用|没用|不喜欢|不清楚/i;
export function summarizeVideo(input:VideoStudyInput){
 const signals=input.signals.filter(s=>s.competitor_id===input.id);
 const insight=createCreatorInsights(signals,input.post,input.triage);const audience=signals.filter(s=>s.author_role!=='creator');
 const positive=audience.filter(s=>praise.test(s.raw_evidence)&&!negatedPraise.test(s.raw_evidence));
 const positiveIds=new Set(positive.map(s=>s.id));
 const other=insight.behaviors.other.map(s=>s.record).filter(s=>!positiveIds.has(s.id));
 const problems=insight.clusters.map(c=>({id:c.id,title:c.title,action:c.action,test:c.test,nextTitle:c.nextTitle,hook:c.hook,outline:c.outline,evidence:c.pain,children:[{id:c.id,title:c.detail,evidence:c.pain}]}));
 return {input,signals,audience,insight,positive,other,problems};
}
export function compareVideos(left:VideoStudyInput,right:VideoStudyInput){
 if(left.id===right.id||canonicalVideoUrl(left.post.url)===canonicalVideoUrl(right.post.url))throw new Error('Choose two different videos or posts.');
 if(!safeSourceUrl(left.post.url)||!safeSourceUrl(right.post.url))throw new Error('Use valid HTTPS source links.');
 const a=summarizeVideo(left),b=summarizeVideo(right);const ids=[...new Set([...a.problems.map(p=>p.id),...b.problems.map(p=>p.id)])];
 const rows=ids.map(id=>{const l=a.problems.find(p=>p.id===id),r=b.problems.find(p=>p.id===id);return {id,title:l?.title||r!.title,left:l?.evidence||[],right:r?.evidence||[],action:l?.action||r!.action,test:l?.test||r!.test};});
 return {left:a,right:b,rows,mixed:left.sample!==right.sample,missing:!a.audience.length||!b.audience.length};
}
export function canonicalVideoUrl(input:string){
 try{const u=new URL(input);const host=u.hostname.replace(/^www\./,'');const id=host==='youtu.be'?u.pathname.slice(1).split('/')[0]:['youtube.com','m.youtube.com','music.youtube.com'].includes(host)?(u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]):null;
  if(id&&/^[\w-]{11}$/.test(id))return 'https://www.youtube.com/watch?v='+id;
  u.hash='';for(const k of ['utm_source','utm_medium','utm_campaign','si','feature','t'])u.searchParams.delete(k);return u.href.replace(/\/$/,'');
 }catch{return input;}
}
const stop=new Set('a an and are as at be by for from how i in is it of on or the this to vs what with your video post study demo illustrative sample'.split(' '));
function tokens(value:string){const normalized=value.normalize('NFKC').toLowerCase();const english=(normalized.match(/[a-z0-9]{3,}/g)||[]).filter(t=>!stop.has(t));const chinese=(normalized.match(/[\u4e00-\u9fff]+/g)||[]).flatMap(t=>t.length<2?[t]:Array.from({length:t.length-1},(_,i)=>t.slice(i,i+2)));return new Set([...english,...chinese]);}
export function findSimilarVideos(target:VideoStudyInput,candidates:VideoStudyInput[]){
 const words=tokens(target.name+' '+target.post.title+' '+target.post.description);
 return candidates.filter(c=>c.id!==target.id&&canonicalVideoUrl(c.post.url)!==canonicalVideoUrl(target.post.url)&&c.sample===target.sample&&safeSourceUrl(c.post.url)).map(candidate=>{const terms=tokens(candidate.name+' '+candidate.post.title+' '+candidate.post.description);const shared=[...terms].filter(t=>words.has(t));return {candidate,shared,rank:shared.length/Math.sqrt(Math.max(1,words.size)*Math.max(1,terms.size))};}).filter(r=>r.shared.length>=2).sort((a,b)=>b.rank-a.rank||a.candidate.name.localeCompare(b.candidate.name)).slice(0,4);
}
export function videoSearchLinks(query:string){const q=query.trim().slice(0,180);return [{name:'Search YouTube',url:'https://www.youtube.com/results?search_query='+encodeURIComponent(q)},{name:'Search web videos',url:'https://www.google.com/search?tbm=vid&q='+encodeURIComponent(q)}];}
