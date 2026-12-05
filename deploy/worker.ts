import { COLLECTION_PATHS, collectionEnv } from "./public-collection";
export { PublicCollectionGate } from "./public-collection";
import { createSiteWorker } from "../backend/intelligence/site-handler";
const api = createSiteWorker({});
/** Optional Cloudflare secrets (wrangler secret put …). Nothing else from env reaches the API. */
type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  PUBLIC_COLLECTION_GATE?: { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } };
  /** Official YouTube Data API v3 key: reliable comment collection from Cloudflare. */
  YOUTUBE_API_KEY?: string;
  /** Optional self-hosted public-reader relay (scripts/public-comment-relay.mjs). */
  YOUTUBE_RELAY_URL?: string;
  YOUTUBE_RELAY_TOKEN?: string;
  YOUTUBE_PUBLIC_WEB?: string;
  /** Set to "0" to skip direct caption reads from this server. */
  YOUTUBE_PUBLIC_CAPTIONS?: string;
};
export default {
  async fetch(request: Request, env: Env) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (COLLECTION_PATHS.has(path)) {
      if (!env.PUBLIC_COLLECTION_GATE) return Response.json({ error: "Public collection protection is not configured. You can still paste or import comments." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      try {
        return await env.PUBLIC_COLLECTION_GATE.get(env.PUBLIC_COLLECTION_GATE.idFromName("public-collection-v1")).fetch(request);
      } catch {
        return Response.json({ error: "Public collection is temporarily unavailable. Your saved data is retained." }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    }
    // Captions are served by the site handler (public tracks, then the authenticated reader). The local-only coverage audit stays off.
    if (path.startsWith("/api/creator/") && path !== "/api/creator/transcript") return Response.json({
      error: "Generative AI is not enabled on this shared preview. Reports, examples and comment imports remain available."
    }, { status: 403, headers: { "Cache-Control": "no-store" } });
    return api.fetch(request, collectionEnv(env));
  }
};
