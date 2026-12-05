import {collectYouTubeComments} from './youtube-comments.ts';
import {parseYouTubeUrl} from '../../packages/adapters/src/youtube/url.ts';
export const PLATFORM_ACCESS = [
  { source: 'GitHub', mode: '公开接口', collector: true, note: '仓库 Issues 或单个 Issue 评论；分页首批最多 30 条，排除 PR。' },
  { source: 'Hacker News', mode: '公开接口', collector: true, note: '指定帖子的一层评论，最多 20 条；不代表全站搜索。' },
  { source: 'App Store', mode: '公开评论 Feed', collector: true, note: '指定 App 与国家区；原文回链可能为评论列表，不保证单条永久链接。' },
  { source: 'YouTube', mode: '需要 API Key', collector: true, note: '服务端 YOUTUBE_API_KEY；分页读取主评论和回复；单批最多 500 条，覆盖不足会明确标注。' },
  { source: 'Reddit', mode: 'JSON / 手动导入', collector: false, note: '登录、OAuth 与访问限制随环境不同；当前无自动采集。' },
  { source: 'Bilibili', mode: 'JSON / 手动导入', collector: false, note: '支持提供的评论响应；未接入或绕过平台风控。' },
  { source: 'Zhihu', mode: '统一 JSON / 手动导入', collector: false, note: '需要提供原文记录；没有可靠的自动采集接入。' },
  { source: 'Xiaohongshu', mode: '统一 JSON / 手动导入', collector: false, note: '需要提供原文记录；不绕过登录或验证码。' },
  { source: 'Stack Exchange', mode: 'JSON / 手动导入', collector: false, note: '支持官方 items 响应；本次未实现在线收集器。' },
];
export async function fetchPlatform(source: string, input: string, options: { env?: Record<string, string | undefined>; fetcher?: typeof fetch } = {}) {
  let url: URL; try { url = new URL(input); } catch { throw new Error('请填写完整来源 URL。'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('需要公开 HTTPS 来源 URL。');
  const fetcher = options.fetcher || fetch; const env = options.env || process.env;
  const get = async (api: string) => { const response = await fetcher(api, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { Accept: 'application/json', 'User-Agent': 'GapLens-Research/1.1' } }); if (!response.ok) throw new Error(`${source} 返回 HTTP ${response.status}，本次没有导入。`); return response.json() as Promise<any>; };
  if (source === 'GitHub') {
    if (url.hostname !== 'github.com') throw new Error('GitHub URL 必须来自 github.com。');
    const match = url.pathname.match(/^\/([\w.-]+)\/([\w.-]+)(?:\/issues(?:\/(\d+))?)?\/?$/);
    if (!match) throw new Error('请粘贴仓库、Issues 列表或单个 Issue URL。');
    const [, owner, repo, issue] = match;
    const api = `https://api.github.com/repos/${owner}/${repo}/issues${issue ? `/${issue}/comments` : ''}?per_page=30&state=all&sort=updated&direction=desc`;
    const fetched = await get(api);
    const batch = issue ? [await get(`https://api.github.com/repos/${owner}/${repo}/issues/${issue}`), ...fetched] : fetched;
    if (!Array.isArray(batch)) throw new Error('GitHub 响应格式无效。');
    const eligible = batch.filter(r => !r.pull_request);
    const payload = eligible.filter(r => [r.title, r.body].filter(Boolean).join('\n\n').trim().length > 0 && [r.title, r.body].filter(Boolean).join('\n\n').trim().length <= 20000);
    const skipped = eligible.length - payload.length;
    return { payload, coverage: `${issue ? '该 Issue 原文及首批最多 30 条评论' : '该仓库最近更新首批最多 30 条 Issues（排除 PR 后可能更少）'}；跳过 ${skipped} 条空白或超长原文，未截断或修改原文`, api };
  }
  if (source === 'Hacker News') {
    if (url.hostname !== 'news.ycombinator.com' || url.pathname !== '/item' || !/^\d+$/.test(url.searchParams.get('id') || '')) throw new Error('请粘贴 Hacker News item URL。');
    const api = `https://hacker-news.firebaseio.com/v0/item/${url.searchParams.get('id')}.json`;
    const parent = await get(api); if (!parent) throw new Error('帖子不存在。');
    const payload = parent.type === 'comment' ? [parent] : await Promise.all((parent.kids || []).slice(0, 20).map((id: number) => get(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)));
    return { payload: payload.filter(Boolean), coverage: '指定帖子最多 20 条第一层评论，未覆盖嵌套回复', api };
  }
  if (source === 'App Store') {
    if (url.hostname !== 'apps.apple.com') throw new Error('请粘贴 apps.apple.com 产品 URL。');
    const id = url.pathname.match(/id(\d+)/)?.[1]; const region = url.pathname.split('/')[1];
    if (!id || !region || !/^[a-z]{2}$/.test(region)) throw new Error('App Store URL 需要国家区与 App ID。');
    const api = `https://itunes.apple.com/${region}/rss/customerreviews/page=1/id=${id}/sortby=mostrecent/json`;
    return { payload: { ...await get(api), source_url: input }, coverage: `${region} 区最新一页评论，原文链接可能指向评论列表`, api };
  }
  if (source === 'YouTube') {
    if (!['www.youtube.com', 'youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname)) throw new Error('请粘贴 YouTube 视频 URL。');
    const id=parseYouTubeUrl(url.href)?.videoId;if(!id)throw Error('需要有效 YouTube video ID。');
    if(!env.YOUTUBE_API_KEY)throw Error('YouTube comments require server YOUTUBE_API_KEY. Use the saved example or browser capture.');
    const batch=await collectYouTubeComments(id,env.YOUTUBE_API_KEY,get);
    const payload={items:batch.records.map(r=>({id:r.id,snippet:{videoId:id,textOriginal:r.text,publishedAt:r.timestamp,authorDisplayName:r.author_id||''}}))};
    return {payload,coverage:batch.coverage,api:'https://www.googleapis.com/youtube/v3/commentThreads?videoId='+id};
  }
  throw new Error(`${source} 目前仅支持原文 JSON 或手动导入，不支持 URL 自动采集。`);
}
