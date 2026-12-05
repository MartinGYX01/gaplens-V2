import { beforeEach, describe, expect, it } from 'vitest';
import { AdapterNotImplementedError, parseYouTubeUrl, YouTubeAdapter } from '@gaplens/adapters';
import { contentFingerprint, identifyContent } from '@gaplens/core';
import { isContentResponse } from '@gaplens/types';
const id = 'dQw4w9WgXcQ';
const url = `https://www.youtube.com/watch?v=${id}`;
const adapter = new YouTubeAdapter();
beforeEach(() => { document.head.innerHTML = ''; document.body.innerHTML = ''; });
describe('YouTube URL boundary', () => {
  it.each([url + '&t=20', `https://youtu.be/${id}?si=abc`, `https://m.youtube.com/watch?v=${id}`, `https://www.youtube.com/shorts/${id}`, `https://www.youtube.com/live/${id}`, `https://www.youtube.com/embed/${id}`])('normalizes %s', input => {
    expect(parseYouTubeUrl(input)).toEqual({ videoId: id, canonicalUrl: url });
  });
  it.each(['not a URL', 'https://www.youtube.com/', 'https://www.youtube.com/results?search_query=x', 'https://www.youtube.com/watch?v=bad', `https://youtube.com.evil.test/watch?v=${id}`, `https://evil.test/?v=${id}`, `ftp://youtube.com/watch?v=${id}`])('rejects %s', input => expect(parseYouTubeUrl(input)).toBeNull());
});
describe('page recognition', () => {
  it('reads title and channel from the current watch page', () => {
    document.body.innerHTML = `<ytd-watch-flexy video-id="${id}"><h1> GapLens  教程 </h1><div id="owner"><div id="channel-name"><a href="/channel/UC123">开发频道</a></div></div></ytd-watch-flexy>`;
    const content = identifyContent({ url, document }, [adapter]);
    expect(content).toMatchObject({ id, title: 'GapLens 教程', channel: { name: '开发频道', id: 'UC123', url: 'https://www.youtube.com/channel/UC123' }, metadataStatus: 'ready' });
    expect(isContentResponse({ content })).toBe(true);
  });
  it('never assigns old metadata to a new SPA video', () => {
    document.body.innerHTML = `<ytd-watch-flexy video-id="aaaaaaaaaaa"><h1>旧标题</h1></ytd-watch-flexy>`;
    document.head.innerHTML = `<meta property="og:url" content="${url}"><meta property="og:title" content="旧标题">`;
    expect(adapter.readContent({ url, document })).toMatchObject({ id, title: null, channel: null, metadataStatus: 'partial' });
  });
  it('uses matching metadata when watch DOM is absent', () => {
    document.head.innerHTML = `<meta property="og:url" content="${url}"><meta property="og:title" content="元数据标题">`;
    expect(adapter.readContent({ url, document })?.title).toBe('元数据标题');
  });
  it('ignores metadata for a different video', () => {
    document.head.innerHTML = '<meta itemprop="videoId" content="aaaaaaaaaaa"><meta property="og:title" content="旧标题">';
    expect(adapter.readContent({ url, document })?.title).toBeNull();
  });
  it('only reads the active Shorts renderer matching this video', () => {
    document.body.innerHTML = `<ytd-reel-video-renderer video-id="aaaaaaaaaaa"><h2>旧视频</h2></ytd-reel-video-renderer><ytd-reel-video-renderer video-id="${id}" is-active><h2>当前短片</h2><div id="channel-name"><a href="/@creator">Creator</a></div></ytd-reel-video-renderer>`;
    expect(adapter.readContent({ url: `https://www.youtube.com/shorts/${id}`, document })).toMatchObject({ title: '当前短片', channel: { name: 'Creator' } });
  });
  it('clears content outside video pages', () => expect(identifyContent({ url: 'https://www.youtube.com/', document }, [adapter])).toBeNull());
  it('explicitly fails unimplemented comment fetching', async () => {
    await expect(adapter.fetchComments(adapter.readContent({ url, document })!)).rejects.toBeInstanceOf(AdapterNotImplementedError);
  });
  it('ignores capture timestamps when deciding whether to notify', () => {
    const content = adapter.readContent({ url, document })!;
    expect(contentFingerprint(content)).toBe(contentFingerprint({ ...content, capturedAt: 'later' }));
  });
  it('rejects malformed message responses', () => expect(isContentResponse({ content: { id } })).toBe(false));
});
