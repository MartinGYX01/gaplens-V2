import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { parseYouTubeUrl } from '@gaplens/adapters';
import { CONTENT_CHANGED, GET_CONTENT, isContentResponse, type ContentItem } from '@gaplens/types';
export type PanelState =
  | { status: 'loading' }
  | { status: 'unsupported' }
  | { status: 'error'; message: string }
  | { status: 'video'; content: ContentItem };
export function useCurrentContent() {
  const [state, setState] = useState<PanelState>({ status: 'loading' });
  const revision = useRef(0);
  const activeTab = useRef<number | undefined>(undefined);
  const refresh = useCallback(async () => {
    const ticket = ++revision.current;
    try {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (ticket !== revision.current) return;
      activeTab.current = tab?.id;
      if (!tab?.id || !tab.url || !parseYouTubeUrl(tab.url)) {
        setState({ status: 'unsupported' }); return;
      }
      const reply: unknown = await browser.tabs.sendMessage(tab.id, { type: GET_CONTENT });
      if (ticket !== revision.current) return;
      if (!isContentResponse(reply)) throw new Error('视频信息格式异常，请刷新 YouTube 页面。');
      // Discard a response from the preceding SPA route; the next update will retry.
      if (reply.content && reply.content.id !== parseYouTubeUrl(tab.url)?.videoId) {
        setState({ status: 'loading' }); return;
      }
      setState(reply.content ? { status: 'video', content: reply.content } : { status: 'unsupported' });
    } catch (error) {
      if (ticket !== revision.current) return;
      setState({ status: 'error', message: error instanceof Error && error.message.includes('格式')
        ? error.message : '尚未连接到页面。安装或重载扩展后，请刷新 YouTube 页面，再点击重新识别。' });
    }
  }, []);
  useEffect(() => {
    let windowId: number | undefined;
    void browser.windows.getCurrent().then(win => { windowId = win.id; });
    const onActivated = (info: { windowId: number }) => { if (windowId === undefined || info.windowId === windowId) void refresh(); };
    const onUpdated = (tabId: number) => { if (tabId === activeTab.current) void refresh(); };
    const onMessage = (message: unknown, sender: { tab?: { id?: number } }) => {
      if (sender.tab?.id === activeTab.current && typeof message === 'object' && message !== null
        && 'type' in message && message.type === CONTENT_CHANGED) void refresh();
    };
    browser.tabs.onActivated.addListener(onActivated);
    browser.tabs.onUpdated.addListener(onUpdated);
    browser.runtime.onMessage.addListener(onMessage);
    void refresh();
    return () => {
      ++revision.current;
      browser.tabs.onActivated.removeListener(onActivated);
      browser.tabs.onUpdated.removeListener(onUpdated);
      browser.runtime.onMessage.removeListener(onMessage);
    };
  }, [refresh]);
  return { state, refresh };
}
