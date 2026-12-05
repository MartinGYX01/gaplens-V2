import type {SocialStudy} from '@gaplens/types';
import {SOURCES,safeSourceUrl} from './intelligence';
const object=(value:unknown):value is Record<string,any>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const text=(value:unknown,max=20000)=>typeof value==='string'&&value.length<=max;
/** Cached and server-returned context stays data, never executable embeds. */
export function isSocialStudy(value:unknown):value is SocialStudy{
 if(!object(value)||!object(value.post))return false;
 if(value.collection!==undefined){const c=value.collection;if(!object(c)||!['api','public_web'].includes(c.method)||!['partial','exhausted'].includes(c.state)||c.remaining!==null||['top_level','replies','requests'].some(k=>!Number.isInteger(c[k])||c[k]<0)||c.top_level+c.replies!==value.records?.length||c.requests>40)return false;}
 if(value.mode!==undefined&&!['live','snapshot','demo'].includes(value.mode))return false;const p=value.post;
 if(!SOURCES.includes(p.platform)||!safeSourceUrl(p.url)||!text(p.title)||!text(p.description)||!text(p.creator,300))return false;
 if(p.creator_id!==undefined&&!text(p.creator_id,300))return false;
 if(p.thumbnail!==undefined&&(typeof p.thumbnail!=='string'||!safeSourceUrl(p.thumbnail)))return false;
 if(p.published_at!==undefined&&(typeof p.published_at!=='string'||!Number.isFinite(Date.parse(p.published_at))))return false;
 if(p.metrics!==undefined&&(!object(p.metrics)||Object.entries(p.metrics).some(([key,n])=>!['views','likes','comments'].includes(key)||(n!==undefined&&(typeof n!=='number'||!Number.isFinite(n)||n<0)))))return false;
 if(!['collected','metadata_only','requires_connection','upload_required','unavailable'].includes(value.access)||!['collected','unavailable'].includes(value.metadata_status)||!text(value.coverage,3000)||!Array.isArray(value.notices)||value.notices.length>20||value.notices.some((n:unknown)=>!text(n,3000)))return false;
 if(typeof value.fetched_at!=='string'||!Number.isFinite(Date.parse(value.fetched_at))||!Array.isArray(value.records)||value.records.length>500)return false;
 return value.records.every((r:unknown)=>object(r)&&text(r.id,1000)&&!!r.id&&text(r.text)&&!!r.text.trim()&&safeSourceUrl(r.url)&&(r.author_id===null||text(r.author_id,300))&&(r.author_role===undefined||['creator','audience','unknown'].includes(r.author_role))&&typeof r.timestamp==='string'&&(r.timestamp_status==='unknown'?r.timestamp==='':Number.isFinite(Date.parse(r.timestamp))));
}
