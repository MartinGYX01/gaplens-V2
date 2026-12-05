import type { ContentItem } from '@gaplens/types';
import type { PageContext, PlatformAdapter } from '@gaplens/adapters';
/** No Chrome APIs here: callers supply adapters and page context. */
export function identifyContent(context: PageContext, adapters: readonly PlatformAdapter[]): ContentItem | null {
  return adapters.find(adapter => adapter.supports(context.url))?.readContent(context) ?? null;
}
export function contentFingerprint(content: ContentItem | null): string {
  if (!content) return 'none';
  const { capturedAt: _capturedAt, ...stable } = content;
  return JSON.stringify(stable);
}

export * from './intelligence';
export * from './sample';
export * from './research';
export * from './product-report';

export * from './source-links';

export * from './social-insights';
export * from './social-study';

export * from "./video-comparison";

export * from "./creator-insights";
export * from "./comment-triage";
export * from './creator-workflow';
export * from './joint-analysis';
