const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export function parseYouTubeUrl(input: string): { videoId: string; canonicalUrl: string } | null {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase();
    let id: string | null = null;
    if (host === 'youtu.be') id = url.pathname.split('/')[1] ?? null;
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v');
      else if (/^\/(shorts|live|embed)\//.test(url.pathname)) id = url.pathname.split('/')[2] ?? null;
    }
    if (!id || !VIDEO_ID.test(id)) return null;
    return { videoId: id, canonicalUrl: `https://www.youtube.com/watch?v=${id}` };
  } catch { return null; }
}
