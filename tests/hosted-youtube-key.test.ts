import { expect, it, vi } from 'vitest';
import { createSiteWorker } from '../backend/intelligence/site-handler';
import worker from '../deploy/worker';

const origin = 'https://gaplens-darkroom.example';
const capabilities = (env: Record<string, string | undefined>) =>
  createSiteWorker({}).fetch(new Request(origin + '/api/capabilities'), env).then((r) => r.json());
const youtube = (b: any) => b.social.find((s: any) => s.platform === 'YouTube');

it('on a shared preview without a key, says YouTube needs uploads instead of promising collection', async () => {
  const b = await capabilities({ GAPLENS_SHARED_PREVIEW: '1', YOUTUBE_PUBLIC_WEB: '0' });
  expect(youtube(b)).toMatchObject({ kind: 'preview_upload', configured: false });
});

it('a YouTube API key on the shared preview is not overridden by the preview restriction', async () => {
  const b = await capabilities({ GAPLENS_SHARED_PREVIEW: '1', YOUTUBE_PUBLIC_WEB: '0', YOUTUBE_API_KEY: 'test-key' });
  expect(youtube(b).kind).not.toBe('preview_upload');
  expect(youtube(b).configured).toBe(true);
});

it('the Cloudflare worker passes only the YouTube secrets through, and the page reader is off by default', async () => {
  const assets = { fetch: vi.fn() };
  const plain = await (await worker.fetch(new Request(origin + '/api/capabilities'), { ASSETS: assets })).json();
  expect(youtube(plain)).toMatchObject({ kind: 'preview_upload', configured: false });
  const keyed = await (await worker.fetch(new Request(origin + '/api/capabilities'), { ASSETS: assets, YOUTUBE_API_KEY: 'test-key' })).json();
  expect(youtube(keyed).configured).toBe(true);
  expect(plain.providers.every((p: any) => !p.configured)).toBe(true);
});
