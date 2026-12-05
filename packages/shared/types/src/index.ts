/** V0.1 supports YouTube only. Add platforms only with implemented adapters. */
export type PlatformId = 'youtube';
export interface ChannelInfo {
  name: string;
  id?: string;
  url?: string;
}
export interface ContentItem {
  platform: PlatformId;
  id: string;
  url: string;
  title: string | null;
  channel: ChannelInfo | null;
  capturedAt: string;
  metadataStatus: 'ready' | 'partial';
}
export interface CommentItem {
  platform: PlatformId;
  id: string;
  contentId: string;
  text: string;
  author: { name: string; id?: string; url?: string };
  publishedAt: string | null;
  likeCount: number;
  parentId?: string;
  sourceUrl?: string;
}
export interface CommentPage {
  items: CommentItem[];
  nextCursor?: string;
}
export interface CommentQuery { cursor?: string; limit?: number; signal?: AbortSignal }
export const GET_CONTENT = 'gaplens:get-content';
export const CONTENT_CHANGED = 'gaplens:content-changed';
export interface ContentResponse { content: ContentItem | null }
export function isContentResponse(value: unknown): value is ContentResponse {
  if (!value || typeof value !== 'object' || !('content' in value)) return false;
  const c = value.content;
  if (c === null) return true;
  if (!c || typeof c !== 'object') return false;
  return 'platform' in c && c.platform === 'youtube'
    && 'id' in c && typeof c.id === 'string'
    && 'url' in c && typeof c.url === 'string'
    && 'title' in c && (c.title === null || typeof c.title === 'string')
    && 'channel' in c && (c.channel === null || (typeof c.channel === 'object'
      && 'name' in c.channel && typeof c.channel.name === 'string'))
    && 'capturedAt' in c && typeof c.capturedAt === 'string'
    && 'metadataStatus' in c && (c.metadataStatus === 'ready' || c.metadataStatus === 'partial');
}


/** Competitive Pain Intelligence V1. Legacy content types remain for adapters. */
export const SIGNAL_TYPES = ['pain', 'switching', 'workaround', 'money'] as const;
export type SignalType = typeof SIGNAL_TYPES[number];
export type Source = 'Reddit' | 'GitHub' | 'App Store' | 'YouTube' | 'Bilibili' | 'Zhihu' | 'Xiaohongshu' | 'Hacker News' | 'Stack Exchange' | 'Instagram' | 'Facebook' | 'TikTok' | 'Douyin' | 'X' | 'LinkedIn' | 'Threads' | 'Pinterest' | 'Snapchat' | 'Other';
export interface Competitor {
  id: string;
  name: string;
  website: string;
  category: string;
  tracking: boolean;
  feedback_url?: string;
}
export interface Gap {
  id: string;
  title: string;
  problem: string;
  audience: string;
  hypothesis: string;
  validation_question: string;
}
export interface EvidenceSignal {
  id: string;
  competitor_id: string;
  source: Source;
  source_record_id: string;
  author_id: string | null;
  author_role?: 'creator'|'audience'|'unknown';
  signal_type: SignalType;
  raw_evidence: string;
  source_url: string;
  timestamp: string;
  /** Unknown dates use an empty timestamp; captured_at remains the actual import time. */
  timestamp_status?: 'known' | 'day' | 'unknown';
  captured_at: string;
  gap_id: string | null;
  evidence_strength: 'direct' | 'indirect';
  confidence: number;
  review_status?: 'pending' | 'reviewed';
  classification_reason?: string;
  provenance: 'sample' | 'manual' | 'connector';
}
export interface Workspace {
  builder_profile?: { audience: string; focus: string; constraints: string };
  schema_version: 1;
  competitors: Competitor[];
  gaps: Gap[];
  signals: EvidenceSignal[];
}
export interface SignalFilters {
  competitor_id?: string;
  signal_type?: SignalType;
  source?: Source;
  gap_id?: string;
  query?: string;
  days?: number;
  provenance?: EvidenceSignal['provenance'];
}

export interface SocialPost {
  platform: Source; url: string; title: string; creator: string; creator_id?:string; description: string;
  thumbnail?: string; published_at?: string; metrics?: {views?:number;likes?:number;comments?:number};
}
export interface SocialStudy {
  collection?:{method:'api'|'public_web';top_level:number;replies:number;requests:number;state:'partial'|'exhausted';remaining:null};
  mode?:'live'|'snapshot'|'demo';
  post: SocialPost;
  records: {id:string;text:string;url:string;timestamp:string;author_id:string|null;author_role?:EvidenceSignal['author_role'];timestamp_status?:EvidenceSignal['timestamp_status']}[];
  access: 'collected'|'metadata_only'|'requires_connection'|'upload_required'|'unavailable';
  metadata_status:'collected'|'unavailable';
  coverage:string; notices:string[]; fetched_at:string;
}
