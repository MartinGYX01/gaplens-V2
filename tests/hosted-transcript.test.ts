// @vitest-environment node
import { it, expect, vi, afterEach } from "vitest";
import { createSiteWorker } from "../backend/intelligence/site-handler";
import { transcriptRelayYouTube } from "../backend/intelligence/youtube-relay";
import worker from "../deploy/worker";

const id = "aaaaaaaaaaa";
const relay = "https://demo-reader.trycloudflare.com/";
const transcript = { url: "https://www.youtube.com/watch?v=" + id, segments: [{ start: 0, end: 2, text: "Hello" }], coverage: "excerpt", origin: "public", label: "Public captions (en)", saved_at: "2026-12-05T00:00:00.000Z" };
const post = (path: string, body: unknown) => new Request("https://gaplens-joint.example.workers.dev" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
afterEach(() => vi.unstubAllGlobals());

it("hosted captions fall back to the authenticated reader when YouTube blocks the server", async () => {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("https://www.youtube.com/")) return new Response("sign in", { status: 403 });
    expect(url).toBe("https://demo-reader.trycloudflare.com/v1/youtube/transcript");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer token-123");
    return Response.json(transcript);
  });
  vi.stubGlobal("fetch", fetcher);
  const r = await createSiteWorker({}).fetch(post("/api/creator/transcript", { video_id: id }), { GAPLENS_SHARED_PREVIEW: "1", YOUTUBE_RELAY_URL: relay, YOUTUBE_RELAY_TOKEN: "token-123" } as any);
  expect(r.status).toBe(200);
  expect(await r.json()).toMatchObject({ origin: "public", coverage: "excerpt" });
});
it("without a reader, a blocked caption read returns a clear error instead of an empty transcript", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
  const r = await createSiteWorker({}).fetch(post("/api/creator/transcript", { video_id: id }), { GAPLENS_SHARED_PREVIEW: "1" } as any);
  expect(r.status).toBe(400);
  expect((await r.json()).error).toMatch(/captions/i);
});
it("rejects malformed ids and mismatched reader captions", async () => {
  const r = await createSiteWorker({}).fetch(post("/api/creator/transcript", { video_id: "../../x" }), {} as any);
  expect(r.status).toBe(400);
  const fetcher = vi.fn(async () => Response.json({ ...transcript, url: "https://www.youtube.com/watch?v=bbbbbbbbbbb" }));
  await expect(transcriptRelayYouTube(id, relay, "t", { fetcher: fetcher as any })).rejects.toThrow(/mismatched/);
  await expect(transcriptRelayYouTube(id, "https://evil.example.com/", "t", { fetcher: fetcher as any })).rejects.toThrow(/endpoint/);
});
it("the worker keeps the local-only coverage audit blocked but serves captions through the site handler", async () => {
  const env = { ASSETS: { fetch: async () => new Response("asset") } };
  const audit = await worker.fetch(post("/api/creator/audit", {}), env as any);
  expect(audit.status).toBe(403);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
  const captions = await worker.fetch(post("/api/creator/transcript", { video_id: id }), env as any);
  expect(captions.status).toBe(503); // Missing persistent quota binding must fail closed.
});

it("reads the mobile-client caption track when the transcript panel is refused, decoding entities once", async () => {
  const { publicYouTubeTranscript } = await import("../backend/intelligence/youtube-transcript");
  const html = '<script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"aaaaaaaaaaa"},"playabilityStatus":{"status":"OK"}};var ytInitialData = {"x":{"getTranscriptEndpoint":{"params":"abc"}}};</script>"INNERTUBE_API_KEY":"AIzaFakeKeyForTests_1234567","INNERTUBE_CONTEXT":{"client":{"clientName":"WEB"}}';
  const fetcher = vi.fn(async (url: string) => {
    if (url.includes("/watch")) return new Response(html);
    if (url.includes("get_transcript")) return new Response("{}", { status: 400 });
    if (url.includes("/youtubei/v1/player")) return Response.json({ videoDetails: { videoId: id }, captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ baseUrl: "https://www.youtube.com/api/timedtext?v=" + id + "&fmt=srv3", languageCode: "en" }] } } });
    expect(url).not.toContain("fmt=");
    return new Response('<transcript><text start="1.5" dur="0.57">Hey there. How&amp;#39;s it going</text><text start="2.07" dur="2.82">Strings &amp; text</text></transcript>');
  });
  const t = await publicYouTubeTranscript(id, { fetcher: fetcher as any });
  expect(t.segments).toEqual([{ start: 1.5, end: 2.07, text: "Hey there. How's it going" }, { start: 2.07, end: 4.89, text: "Strings & text" }]);
  expect(t).toMatchObject({ origin: "public", coverage: "excerpt", label: "Public captions (en)" });
});
