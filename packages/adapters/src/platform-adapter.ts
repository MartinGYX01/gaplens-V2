import type { CommentPage, CommentQuery, ContentItem, PlatformId } from '@gaplens/types';
export interface PageContext { url: string; document: Document }
/** Page recognition is synchronous and browser-independent; fetching is an explicit boundary. */
export interface PlatformAdapter {
  readonly platform: PlatformId;
  supports(url: string): boolean;
  readContent(context: PageContext): ContentItem | null;
  fetchComments(content: ContentItem, query?: CommentQuery): Promise<CommentPage>;
}
export class AdapterNotImplementedError extends Error {
  constructor(feature: string) {
    super(`${feature} 尚未实现`);
    this.name = 'AdapterNotImplementedError';
  }
}
