import type { ChannelInfo, CommentPage, CommentQuery, ContentItem } from '@gaplens/types';
import { AdapterNotImplementedError, type PageContext, type PlatformAdapter } from '../platform-adapter';
import { parseYouTubeUrl } from './url';
const clean = (value: string | null | undefined) => value?.replace(/\s+/g, ' ').trim() || null;
function channelFrom(anchor: HTMLAnchorElement | null, base: string): ChannelInfo | null {
  const name = clean(anchor?.textContent);
  if (!anchor || !name) return null;
  const raw = anchor.getAttribute('href');
  const result: ChannelInfo = { name };
  if (raw) {
    try {
      const url = new URL(raw, base);
      if (['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(url.hostname)) {
        result.url = url.href;
        if (url.pathname.startsWith('/channel/')) result.id = url.pathname.split('/')[2];
      }
    } catch { /* A channel name remains useful without a valid link. */ }
  }
  return result;
}
export class YouTubeAdapter implements PlatformAdapter {
  readonly platform = 'youtube' as const;
  supports(url: string) { return parseYouTubeUrl(url) !== null; }
  readContent({ url, document: doc }: PageContext): ContentItem | null {
    const parsed = parseYouTubeUrl(url);
    if (!parsed) return null;
    let title: string | null = null;
    let channel: ChannelInfo | null = null;
    const path = new URL(url).pathname;
    const watch = doc.querySelector('ytd-watch-flexy');
    // YouTube keeps the previous DOM during SPA navigation. Never attach it to a new video ID.
    const watchMatches = watch?.getAttribute('video-id') === parsed.videoId;
    if (path === '/watch' && watchMatches) {
      title = clean(watch.querySelector('h1.ytd-watch-metadata yt-formatted-string, #title h1 yt-formatted-string, h1')?.textContent);
      channel = channelFrom(watch.querySelector<HTMLAnchorElement>('#owner #channel-name a, ytd-video-owner-renderer #channel-name a'), url);
    }
    const short = Array.from(doc.querySelectorAll('ytd-reel-video-renderer'))
      .find(el => el.getAttribute('video-id') === parsed.videoId && el.hasAttribute('is-active'));
    if (path.startsWith('/shorts/') && short) {
      title = clean(short.querySelector('h2, #title')?.textContent);
      channel = channelFrom(short.querySelector<HTMLAnchorElement>('#channel-name a, .ytReelChannelBarViewModelChannelName a'), url);
    }
    // Metadata fallback is allowed only if its video URL/identifier matches the current route.
    const metaId = doc.querySelector('meta[itemprop="videoId"]')?.getAttribute('content');
    const metaUrl = doc.querySelector('meta[property="og:url"]')?.getAttribute('content');
    const metaMatches = metaId === parsed.videoId || (!!metaUrl && parseYouTubeUrl(metaUrl)?.videoId === parsed.videoId);
    if (metaMatches && (!watch || watchMatches || path !== '/watch')) {
      title ??= clean(doc.querySelector('meta[property="og:title"], meta[name="title"]')?.getAttribute('content'));
      const author = clean(doc.querySelector('[itemprop="author"] [itemprop="name"]')?.getAttribute('content'));
      if (!channel && author) channel = { name: author };
    }
    return {
      platform: this.platform, id: parsed.videoId, url: parsed.canonicalUrl, title, channel,
      capturedAt: new Date().toISOString(), metadataStatus: title && channel ? 'ready' : 'partial',
    };
  }
  async fetchComments(_content: ContentItem, _query?: CommentQuery): Promise<CommentPage> {
    throw new AdapterNotImplementedError('YouTube 评论获取');
  }
}
export { parseYouTubeUrl } from './url';
