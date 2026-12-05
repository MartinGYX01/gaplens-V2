import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ContentItem } from '@gaplens/types';
import { CONTENT_CHANGED } from '@gaplens/types';
const fake = vi.hoisted(() => {
  const event = () => ({ addListener: vi.fn(), removeListener: vi.fn() });
  return { tabs: { query: vi.fn(), sendMessage: vi.fn(), onActivated: event(), onUpdated: event() },
    windows: { getCurrent: vi.fn() }, runtime: { onMessage: event() } };
});
vi.mock('wxt/browser', () => ({ browser: fake }));
import { useCurrentContent } from '../apps/extension/src/use-current-content';
// Preserve regression coverage for the legacy adapter bridge independently of V1 UI.
function App() {
  const { state } = useCurrentContent();
  return createElement('div', null, state.status === 'video' ? `${state.content.title} ${state.content.channel?.name}`
    : state.status === 'error' ? state.message : state.status === 'unsupported' ? '打开 YouTube 视频' : '加载中');
}
let host: HTMLDivElement;
let root: Root;
const content: ContentItem = {
  platform: 'youtube', id: 'dQw4w9WgXcQ', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  title: '当前标题', channel: { name: '测试频道' }, capturedAt: '2026-10-07T00:00:00Z', metadataStatus: 'ready',
};
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  fake.tabs.query.mockResolvedValue([{ id: 1, url: content.url }]);
  fake.tabs.sendMessage.mockResolvedValue({ content });
  fake.windows.getCurrent.mockResolvedValue({ id: 10 });
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
const mount = async () => { await act(async () => root.render(createElement(App))); };
it('renders recognized metadata and clears it when switching to an unsupported page', async () => {
  await mount();
  expect(host.textContent).toContain('当前标题');
  fake.tabs.query.mockResolvedValue([{ id: 2, url: 'https://example.com' }]);
  const changed = fake.tabs.onActivated.addListener.mock.calls[0]![0];
  await act(async () => changed({ windowId: 10 }));
  expect(host.textContent).not.toContain('当前标题');
  expect(host.textContent).toContain('打开 YouTube 视频');
});
it('retries after a missing content script when the active page notifies the panel', async () => {
  fake.tabs.sendMessage.mockRejectedValueOnce(new Error('Receiving end does not exist'));
  await mount();
  expect(host.textContent).toContain('请刷新 YouTube 页面');
  const listener = fake.runtime.onMessage.addListener.mock.calls[0]![0];
  await act(async () => listener({ type: CONTENT_CHANGED }, { tab: { id: 1 } }));
  expect(host.textContent).toContain('测试频道');
});
it('discards a delayed response from the previous active tab', async () => {
  let resolveOld!: (value: { content: ContentItem }) => void;
  fake.tabs.sendMessage.mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
  await mount();
  fake.tabs.query.mockResolvedValue([{ id: 2, url: 'https://example.com' }]);
  const changed = fake.tabs.onActivated.addListener.mock.calls[0]![0];
  await act(async () => changed({ windowId: 10 }));
  await act(async () => resolveOld({ content }));
  expect(host.textContent).not.toContain('当前标题');
  expect(host.textContent).toContain('打开 YouTube 视频');
});
it('removes browser event listeners when the panel closes', async () => {
  await mount();
  await act(async () => root.unmount());
  expect(fake.tabs.onActivated.removeListener).toHaveBeenCalledWith(fake.tabs.onActivated.addListener.mock.calls[0]![0]);
  expect(fake.tabs.onUpdated.removeListener).toHaveBeenCalledWith(fake.tabs.onUpdated.addListener.mock.calls[0]![0]);
  expect(fake.runtime.onMessage.removeListener).toHaveBeenCalledWith(fake.runtime.onMessage.addListener.mock.calls[0]![0]);
  root = createRoot(host);
});
