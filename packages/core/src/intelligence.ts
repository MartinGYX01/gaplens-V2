import { SIGNAL_TYPES, type Workspace, type EvidenceSignal, type SignalFilters, type Gap } from '@gaplens/types';
export const SOURCES = ['Reddit', 'GitHub', 'App Store', 'YouTube', 'Bilibili', 'Zhihu', 'Xiaohongshu', 'Hacker News', 'Stack Exchange', 'Instagram', 'Facebook', 'TikTok', 'Douyin', 'X', 'LinkedIn', 'Threads', 'Pinterest', 'Snapchat', 'Other'] as const;
export function safeSourceUrl(value: string): boolean {
  try { const url = new URL(value); return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password; } catch { return false; }
}
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const date = (value: unknown): value is string => nonempty(value) && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
/** All imports cross this boundary before reaching storage or the interface. */
export function parseWorkspace(value: unknown): Workspace {
  if (!record(value) || value.schema_version !== 1 || !Array.isArray(value.competitors) || !Array.isArray(value.gaps) || !Array.isArray(value.signals)) throw new Error('工作区格式无效：需要 schema_version、competitors、gaps、signals。');
  const unique = (rows: unknown[], name: string) => {
    const ids = new Set<string>();
    for (const row of rows) {
      if (!record(row) || !nonempty(row.id) || ids.has(row.id)) throw new Error(`${name} ID 缺失或重复。`);
      ids.add(row.id);
    }
    return ids;
  };
  const profile = value.builder_profile;
  if (profile !== undefined && (!record(profile) || !['audience', 'focus', 'constraints'].every(key => typeof profile[key] === 'string'))) throw new Error('开发目标格式无效。');
  const competitors = unique(value.competitors, 'Competitor');
  const gaps = unique(value.gaps, 'Gap'); unique(value.signals, 'Signal');
  for (const c of value.competitors) {
    if (!record(c) || !nonempty(c.name) || !nonempty(c.category) || typeof c.website !== 'string' || !safeSourceUrl(c.website) || typeof c.tracking !== 'boolean') throw new Error('竞争产品字段无效。');
    if (c.feedback_url !== undefined && (typeof c.feedback_url !== 'string' || (c.feedback_url && !safeSourceUrl(c.feedback_url)))) throw new Error('反馈来源链接无效。');
  }
  for (const g of value.gaps) {
    if (!record(g) || !['title', 'problem', 'audience', 'hypothesis', 'validation_question'].every(key => nonempty(g[key]))) throw new Error('Gap 字段无效。');
  }
  for (const s of value.signals) {
    if (!record(s) || typeof s.competitor_id !== 'string' || !competitors.has(s.competitor_id)
      || !SIGNAL_TYPES.includes(s.signal_type as never) || !SOURCES.includes(s.source as never)
      || !nonempty(s.raw_evidence) || !nonempty(s.source_record_id)
      || !(s.author_id === null || nonempty(s.author_id))
      || !(s.author_role===undefined||['creator','audience','unknown'].includes(String(s.author_role)))
      || typeof s.source_url !== 'string' || !safeSourceUrl(s.source_url)
      || !(s.timestamp_status === 'unknown' ? s.timestamp === '' : date(s.timestamp)) || !date(s.captured_at)
      || !(s.timestamp_status === undefined || ['known','day','unknown'].includes(String(s.timestamp_status)))
      || !(s.gap_id === null || (typeof s.gap_id === 'string' && gaps.has(s.gap_id)))
      || !['direct', 'indirect'].includes(String(s.evidence_strength))
      || typeof s.confidence !== 'number' || !Number.isFinite(s.confidence) || s.confidence < 0 || s.confidence > 1
      || !(s.review_status === undefined || ['pending', 'reviewed'].includes(String(s.review_status)))
      || !(s.classification_reason === undefined || typeof s.classification_reason === 'string')
      || !['sample', 'manual', 'connector'].includes(String(s.provenance))) throw new Error('Signal 字段无效：请检查竞争产品、证据链接、时间、gap 和 confidence (0–1)。');
  }
  return value as unknown as Workspace;
}
/** Source + record ID dedupe. Sample and actual evidence cannot suppress each other. */
export function dedupeSignals(signals: readonly EvidenceSignal[]): EvidenceSignal[] {
  const seen = new Set<string>();
  return signals.filter(s => {
    const key = JSON.stringify([s.provenance === 'sample', s.source, s.source_record_id]);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}
/** Merge pasted originals without counting an already collected permalink twice. */
export function mergePastedFeedback(existing: readonly EvidenceSignal[], incoming: readonly EvidenceSignal[]): EvidenceSignal[] {
  const canonical = (value:string) => {const url=new URL(value); for(const key of Array.from(url.searchParams.keys())) if(/^(xsec_token|xsec_source|utm_.+|share_.+)$/.test(key))url.searchParams.delete(key);url.searchParams.sort();return url.href;};
  const merged=[...existing];
  for(const item of incoming){
    const duplicate=merged.some(old=>old.provenance!=='sample' && old.competitor_id===item.competitor_id && old.source===item.source
      && old.raw_evidence.replace(/\r\n?/g,'\n').trim()===item.raw_evidence.replace(/\r\n?/g,'\n').trim() && canonical(old.source_url)===canonical(item.source_url)
      && (!old.author_id||!item.author_id||old.author_id===item.author_id)
      && (!old.timestamp||!item.timestamp||old.timestamp.slice(0,10)===item.timestamp.slice(0,10)));
    if(!duplicate)merged.push(item);
  }
  return dedupeSignals(merged);
}
export function filterSignals(signals: readonly EvidenceSignal[], filters: SignalFilters, now = new Date()): EvidenceSignal[] {
  const query = filters.query?.trim().toLowerCase();
  return dedupeSignals(signals).filter(s => (!filters.competitor_id || s.competitor_id === filters.competitor_id)
    && (!filters.signal_type || s.signal_type === filters.signal_type)
    && (!filters.source || s.source === filters.source)
    && (!filters.gap_id || s.gap_id === filters.gap_id)
    && (!filters.provenance || s.provenance === filters.provenance)
    && (!query || s.raw_evidence.toLowerCase().includes(query))
    && (!filters.days || (Date.parse(s.timestamp) >= now.getTime() - filters.days * 86400000 && Date.parse(s.timestamp) <= now.getTime())))
    .sort((a, b) => (Date.parse(b.timestamp)||0) - (Date.parse(a.timestamp)||0));
}
export function summarizeGap(gap: Gap, signals: readonly EvidenceSignal[]) {
  const evidence = dedupeSignals(signals).filter(s => s.gap_id === gap.id && s.review_status !== 'pending');
  const counts = Object.fromEntries(SIGNAL_TYPES.map(type => [type, evidence.filter(s => s.signal_type === type).length])) as Record<typeof SIGNAL_TYPES[number], number>;
  return { ...gap, evidence, counts,
    sources: new Set(evidence.map(s => s.source)).size,
    competitors: new Set(evidence.map(s => s.competitor_id)).size,
    identifiable_users: new Set(evidence.filter(s => s.author_id).map(s => JSON.stringify([s.source, s.author_id]))).size,
    unknown_authors: evidence.filter(s => !s.author_id).length,
    direct: evidence.filter(s => s.evidence_strength === 'direct').length,
    sample: evidence.filter(s => s.provenance === 'sample').length,
  };
}
