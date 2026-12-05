import { createSiteWorker } from '../backend/intelligence/site-handler';

/** One account-wide object, not one counter per Worker isolate. Counts failures too. */
export const COLLECTION_POLICY = { dailyNetwork: 20, dailySite: 200, minuteNetwork: 4, minuteSite: 40, concurrentNetwork: 1, concurrentSite: 4 } as const;
export const COLLECTION_PATHS = new Set(['/api/social/research', '/api/creator/transcript', '/api/collect', '/api/research', '/api/market/research']);
interface Transaction {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<unknown>;
}
export interface CollectionStorage extends Transaction {
  transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T>;
}
export interface CollectionEnv {
  YOUTUBE_API_KEY?: string; YOUTUBE_RELAY_URL?: string; YOUTUBE_RELAY_TOKEN?: string;
  YOUTUBE_PUBLIC_WEB?: string; YOUTUBE_PUBLIC_CAPTIONS?: string;
}
export function collectionEnv(env: CollectionEnv) {
  return {
    GAPLENS_SHARED_PREVIEW: '1', GAPLENS_PUBLIC_MODEL_ANALYSIS: 'false',
    YOUTUBE_PUBLIC_WEB: env.YOUTUBE_PUBLIC_WEB === '1' ? '1' : '0',
    YOUTUBE_PUBLIC_CAPTIONS: env.YOUTUBE_PUBLIC_CAPTIONS === '0' ? '0' : '1',
    YOUTUBE_API_KEY: env.YOUTUBE_API_KEY, YOUTUBE_RELAY_URL: env.YOUTUBE_RELAY_URL,
    YOUTUBE_RELAY_TOKEN: env.YOUTUBE_RELAY_TOKEN,
  };
}
interface Ledger {
  day: number; salt: string; total: number; minute: number; minuteTotal: number;
  networks: Record<string, { total: number; minute: number; minuteTotal: number }>;
  leases: Record<string, { network: string; until: number }>;
  cache: { key: string; until: number }[];
}
const json = (status: number, error: string, retry = 60) => Response.json({ error }, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(status === 429 ? { 'Retry-After': String(retry) } : {}) },
});
const dayOf = (now: number) => Math.floor(now / 86400000);
const fresh = (now: number): Ledger => ({ day: dayOf(now), salt: crypto.randomUUID(), total: 0, minute: Math.floor(now / 60000), minuteTotal: 0, networks: {}, leases: {}, cache: [] });
async function networkKey(ip: string, salt: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + ip));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
function cacheKey(path: string, body: Record<string, unknown>) {
  if (path === '/api/creator/transcript' && typeof body.video_id === 'string' && /^[\w-]{11}$/.test(body.video_id)) return 'captions:' + body.video_id;
  if (path !== '/api/social/research' || typeof body.url !== 'string') return '';
  try {
    const u = new URL(body.url);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return '';
    const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : ['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname) ? u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1] : '';
    return id && /^[\w-]{11}$/.test(id) ? 'comments:' + id : '';
  } catch { return ''; }
}
async function requestBody(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length')) > 1_000_000) throw Error('Request too large.');
  const reader = request.body?.getReader(); if (!reader) throw Error('JSON is required.');
  const parts: Uint8Array[] = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 1_000_000) { await reader.cancel(); throw Error('Request too large.'); } parts.push(value); }
  const all = new Uint8Array(size); let offset = 0; for (const part of parts) { all.set(part, offset); offset += part.length; }
  const value = JSON.parse(new TextDecoder().decode(all));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('JSON object required.');
  return value;
}

/** Exported Durable Object fetch class. Its binding is reachable only through the Worker. */
export class PublicCollectionGate {
  private readonly api = createSiteWorker({});
  private readonly pending = new Map<string, Promise<Response>>();
  constructor(private readonly ctx: { storage: CollectionStorage }, private readonly env: CollectionEnv) {}

  private async reserve(ip: string) {
    const now = Date.now(), day = dayOf(now), minute = Math.floor(now / 60000);
    // Salt is persisted, daily, and independent of any provider credential. Never persist raw IPs.
    const salt = await this.ctx.storage.transaction(async tx => {
      let state = await tx.get<Ledger>('ledger');
      if (!state || state.day !== day) { const previous = state; state = fresh(now); state.cache = previous?.cache || []; state.leases = previous?.leases || {}; await tx.put('ledger', state); }
      return state.salt;
    });
    const network = await networkKey(ip, salt), ticket = crypto.randomUUID();
    return this.ctx.storage.transaction(async tx => {
      const state = await tx.get<Ledger>('ledger');
      if (!state || state.day !== day || state.salt !== salt) return { allowed: false as const, retry: 1 };
      for (const [id, lease] of Object.entries(state.leases)) if (lease.until <= now) delete state.leases[id];
      const n = state.networks[network] || { total: 0, minute, minuteTotal: 0 };
      if (state.minute !== minute) { state.minute = minute; state.minuteTotal = 0; }
      if (n.minute !== minute) { n.minute = minute; n.minuteTotal = 0; }
      const active = Object.values(state.leases);
      const daily = n.total >= COLLECTION_POLICY.dailyNetwork || state.total >= COLLECTION_POLICY.dailySite;
      if (daily || n.minuteTotal >= COLLECTION_POLICY.minuteNetwork || state.minuteTotal >= COLLECTION_POLICY.minuteSite || active.length >= COLLECTION_POLICY.concurrentSite || active.filter(l => l.network === network).length >= COLLECTION_POLICY.concurrentNetwork)
        return { allowed: false as const, retry: daily ? Math.max(1, Math.ceil(((day + 1) * 86400000 - now) / 1000)) : 60 };
      n.total++; n.minuteTotal++; state.total++; state.minuteTotal++; state.networks[network] = n;
      state.leases[ticket] = { network, until: now + 180000 };
      await tx.put('ledger', state);
      return { allowed: true as const, ticket };
    });
  }
  private async release(ticket: string) {
    await this.ctx.storage.transaction(async tx => { const state = await tx.get<Ledger>('ledger'); if (state) { delete state.leases[ticket]; await tx.put('ledger', state); } });
  }
  private async cached(key: string) {
    if (!key) return undefined;
    const entry = await this.ctx.storage.get<{ until: number; text: string }>('cache:' + key);
    return entry && entry.until > Date.now() ? entry.text : undefined;
  }
  private async store(key: string, response: Response) {
    if (!key || !response.ok) return;
    const text = await response.clone().text();
    if (new TextEncoder().encode(text).length > 96000) return;
    const value = JSON.parse(text);
    if (key.startsWith('comments:') ? !Array.isArray(value.records) || !value.records.length : !Array.isArray(value.segments) || !value.segments.length) return;
    const until = Date.now() + 600000;
    await this.ctx.storage.transaction(async tx => {
      const state = await tx.get<Ledger>('ledger'); if (!state) return;
      const expired = state.cache.filter(c => c.until <= Date.now() || c.key === key);
      state.cache = state.cache.filter(c => c.until > Date.now() && c.key !== key);
      state.cache.push({ key, until });
      while (state.cache.length > 16) expired.push(state.cache.shift()!);
      for (const c of expired) await tx.delete('cache:' + c.key);
      await tx.put('cache:' + key, { until, text }); await tx.put('ledger', state);
    });
  }
  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (!COLLECTION_PATHS.has(path)) return json(404, 'Endpoint not found.');
    if (request.method !== 'POST') return json(405, 'POST required.');
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') return json(403, 'Cross-site requests are not allowed.');
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json(415, 'JSON required.');
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip) return json(503, 'Public collection needs a trusted network identifier. You can still import comments.');
    let body: Record<string, unknown>;
    try { body = await requestBody(request.clone()); } catch { return json(400, 'A JSON object of at most 1 MB is required.'); }
    let grant: Awaited<ReturnType<PublicCollectionGate['reserve']>>;
    try { grant = await this.reserve(ip); } catch { return json(503, 'Collection protection is unavailable. Please retry later or import comments.'); }
    if (!grant.allowed) return json(429, 'The public collection limit was reached. Retry later or paste/import your comments.', grant.retry);
    try {
      const key = cacheKey(path, body), cached = await this.cached(key);
      if (cached) return new Response(cached, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-GapLens-Cache': 'hit', 'X-Content-Type-Options': 'nosniff' } });
      const pending = key ? this.pending.get(key) : undefined;
      if (pending) return (await pending).clone();
      const job = (async () => { const result = await this.api.fetch(request, collectionEnv(this.env)); await this.store(key, result); return result; })();
      if (key) this.pending.set(key, job);
      try { return (await job).clone(); } finally { if (key) this.pending.delete(key); }
    } catch { return json(503, 'Collection could not finish. Your saved comments are retained.'); }
    finally { try { await this.release(grant.ticket); } catch { /* Persistent leases expire; attempts remain charged. */ } }
  }
}
