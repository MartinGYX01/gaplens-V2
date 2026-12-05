import type { Source, EvidenceSignal, SignalType } from '@gaplens/types';
export const IMPORT_PLATFORMS = ['GitHub', 'Reddit', 'YouTube', 'App Store', 'Bilibili', 'Zhihu', 'Xiaohongshu', 'Hacker News', 'Stack Exchange', 'Instagram', 'Facebook', 'TikTok', 'Douyin', 'X', 'LinkedIn', 'Threads', 'Pinterest', 'Snapchat', 'Other'] as const;
export interface ImportedRecord { id: string; text: string; url: string; timestamp: string; author_id: string | null; author_role?:EvidenceSignal['author_role']; timestamp_status?: EvidenceSignal['timestamp_status'] }
const obj = (v: unknown): Record<string, any> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, any> : {};
const list = (v: unknown): any[] => Array.isArray(v) ? v : [];
const text = (v: unknown): string => typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
function iso(value: unknown): string {
  const d = typeof value === 'number' ? new Date(value < 1e12 ? value * 1000 : value) : new Date(String(value));
  if (!Number.isFinite(d.getTime())) throw new Error('记录缺少有效发布时间；不能用采集时间冒充。');
  return d.toISOString();
}
export function normalizePlatformRecords(platform: Source, payload: unknown): ImportedRecord[] {
  const root = obj(payload);
  const normalized = list(root.records);
  let rows: ImportedRecord[];
  if (normalized.length) rows = normalized.map(r => ({ id: text(r.id), text: text(r.text), url: text(r.url), timestamp: iso(r.timestamp), author_id: text(r.author_id) || null }));
  else if (platform === 'GitHub') rows = list(payload).filter(r => !r.pull_request).map(r => ({ id: `${text(r.repository_url) || new URL(text(r.html_url)).pathname.split('/').slice(0, 3).join('/')}:${r.id}`, text: [text(r.title), text(r.body)].filter(Boolean).join('\n\n'), url: text(r.html_url), timestamp: iso(r.created_at), author_id: text(r.user?.login) || null }));
  else if (platform === 'Reddit') {
    const listings = Array.isArray(payload) ? payload : [payload];
    rows = listings.flatMap(p => list(obj(p).data?.children)).filter(r => ['t1', 't3'].includes(r.kind)).map(({ data: r }) => ({ id: text(r.name) || text(r.id), text: [text(r.title), text(r.selftext) || text(r.body)].filter(Boolean).join('\n\n'), url: r.permalink ? `https://www.reddit.com${r.permalink}` : text(r.url), timestamp: iso(r.created_utc), author_id: r.author && r.author !== '[deleted]' ? text(r.author) : null }));
  } else if (platform === 'YouTube') rows = list(root.items).map(item => { const r = item.snippet?.topLevelComment ?? item; const s = obj(r.snippet); return { id: text(r.id), text: text(s.textOriginal), url: `https://www.youtube.com/watch?v=${encodeURIComponent(text(s.videoId || item.snippet?.videoId))}&lc=${encodeURIComponent(text(r.id))}`, timestamp: iso(s.publishedAt), author_id: text(s.authorChannelId?.value) || text(s.authorDisplayName) || null }; });
  else if (platform === 'App Store') rows = list(root.feed?.entry).filter(r => r.content?.label && r.updated?.label).map(r => ({ id: text(r.id?.label), text: [text(r.title?.label), text(r.content?.label)].filter(Boolean).join('\n\n'), url: text(r.link?.attributes?.href) || text(root.source_url), timestamp: iso(r.updated?.label), author_id: text(r.author?.name?.label) || null }));
  else if (platform === 'Bilibili') rows = list(root.data?.replies).map(r => ({ id: text(r.rpid_str || r.rpid), text: text(r.content?.message), url: `https://www.bilibili.com/video/${encodeURIComponent(text(root.bvid))}/#reply${encodeURIComponent(text(r.rpid_str || r.rpid))}`, timestamp: iso(r.ctime), author_id: text(r.member?.mid) || null }));
  else if (platform === 'Hacker News') rows = list(payload).filter(r => r.type === 'comment' && !r.deleted && !r.dead).map(r => ({ id: text(r.id), text: text(r.text), url: `https://news.ycombinator.com/item?id=${r.id}`, timestamp: iso(r.time), author_id: text(r.by) || null }));
  else if (platform === 'Stack Exchange') rows = list(root.items).map(r => ({ id: text(r.question_id || r.answer_id || r.comment_id), text: [text(r.title), text(r.body)].filter(Boolean).join('\n\n'), url: text(r.link), timestamp: iso(r.creation_date), author_id: text(r.owner?.user_id) || null }));
  else throw new Error(`${platform} 需要统一 records JSON 或手动录入；没有自动抓取能力。`);
  if (!rows.length) throw new Error('没有可导入的原文记录；不会把空响应当作成功。');
  if (rows.length > 500) throw new Error('单次导入最多 500 条记录。');
  for (const r of rows) {
    let url: URL; try { url = new URL(r.url); } catch { throw new Error('记录缺少有效来源链接。'); }
    if (!r.id || !r.text || r.text.length > 20000 || url.protocol !== 'https:' || url.username || url.password) throw new Error('记录缺少 ID、原文或 HTTPS 链接。');
    if (platform === 'Bilibili' && !text(root.bvid) && !normalized.length) throw new Error('Bilibili 导出需要 bvid，才能关联正确视频。');
  }
  return rows;
}
/** Initial label is a tentative research tag, never a verified finding. */
export function suggestSignalType(raw: string): { type: SignalType; reason: string; confidence: number } {
  if (/(would pay|willing to pay|愿意付费|愿意花|付钱)/i.test(raw)) return { type: 'money', reason: '原文包含付费意向表达；仍需人工核对条件与语境。', confidence: .6 };
  if (/(stopped using|moved away|switched from|cancelled|放弃|迁移|换成|不用了)/i.test(raw)) return { type: 'switching', reason: '检测到离开或更换工具表述，尚未人工复核。', confidence: .6 };
  if (/(workaround|manually|script|spreadsheet|手动|脚本|凑合|替代办法)/i.test(raw)) return { type: 'workaround', reason: '检测到人工步骤或替代工具，尚未人工复核。', confidence: .5 };
  return { type: 'pain', reason: '待分类反馈，暂放入 pain 候选；不代表原文已证明痛点。', confidence: .2 };
}
export function recordsToSignals(platform: Source, records: ImportedRecord[], competitor_id: string, provenance: 'manual' | 'connector' = 'manual'): EvidenceSignal[] {
  return records.map(r => { const suggested = suggestSignalType(r.text); return {
    id: crypto.randomUUID(), competitor_id, source: platform, source_record_id: r.id, author_id: r.author_id, author_role:r.author_role,
    signal_type: suggested.type, raw_evidence: r.text, source_url: r.url, timestamp: r.timestamp,
    timestamp_status: r.timestamp_status, captured_at: new Date().toISOString(), gap_id: null, evidence_strength: 'indirect', confidence: suggested.confidence,
    provenance, review_status: 'pending', classification_reason: suggested.reason,
  }; });
}

/** A pasted paragraph is one user-supplied record, never fabricated comments or authors. */
export function createPastedRecord(raw:string,sourceUrl:string,publishedDate='',author=''):ImportedRecord {
 const content=raw.trim();let url:URL;try{url=new URL(sourceUrl);}catch{throw new Error('请提供原文的 HTTPS 来源链接。');}
 if(url.protocol!=='https:'||url.username||url.password)throw new Error('请提供原文的 HTTPS 来源链接。');
 if(!content||content.length>20000)throw new Error('请粘贴 1–20000 字的原文。');
 let timestamp='';
 if(publishedDate){const parsed=new Date(publishedDate+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(publishedDate)||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==publishedDate||parsed.getTime()>Date.now())throw new Error('原文日期无效，或在未来。');timestamp=parsed.toISOString();}

 // Ignore volatile share query parameters in identity, while preserving the provided source URL.
 const stableUrl=new URL(url.href);for(const key of Array.from(stableUrl.searchParams.keys()))if(/^(xsec_token|xsec_source|utm_.+|share_.+)$/.test(key))stableUrl.searchParams.delete(key);stableUrl.searchParams.sort();
 const identity=JSON.stringify([stableUrl.href,content,publishedDate,author.trim()]);let hash=14695981039346656037n;for(const char of identity)hash=BigInt.asUintN(64,(hash^BigInt(char.codePointAt(0)!))*1099511628211n);
 return {id:'pasted:'+url.hostname+url.pathname+':'+hash.toString(16),text:content,url:sourceUrl,timestamp,timestamp_status:publishedDate?'day':'unknown',author_id:author.trim()||null};
}
