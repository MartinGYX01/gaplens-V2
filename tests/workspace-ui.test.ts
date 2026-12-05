import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { LegacyApp as App } from '../apps/extension/entrypoints/sidepanel/App';
import { STORAGE_KEY, loadWorkspace, saveWorkspace } from '../apps/extension/src/workspace-storage';
import { createSampleWorkspace } from '@gaplens/core';
let host: HTMLDivElement; let root: Root;
beforeEach(() => { localStorage.clear(); Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });
const mount = async () => { await act(async () => root.render(createElement(App))); };
const click = async (element: Element) => { await act(async () => (element as HTMLElement).click()); };
const button = (text: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes(text))!;
const navigate = async (text: string) => click(host.querySelector(`nav button[data-page="${text}"]`)!);
const select = async (label: string, value: string) => { await act(async () => { const node = host.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement; node.value = value; node.dispatchEvent(new Event('change', { bubbles: true })); }); };
it('walks from competitor to signals to gap evidence and clearly labels fictional quotes', async () => {
  await mount(); expect(host.querySelectorAll('nav button')).toHaveLength(4);
  await click(button('查看信号')); expect(host.querySelectorAll('.signal-card')).toHaveLength(5);
  await select('筛选信号类型', 'switching'); expect(host.querySelectorAll('.signal-card')).toHaveLength(2);
  await click(button('核对证据')); expect(host.querySelector('.evidence-detail')?.textContent).toContain('这是虚构演示原文');
  expect(host.querySelector('.evidence-detail a')?.textContent).toContain('产品官网');
  await click(button('重置筛选')); await navigate('Gaps'); expect(host.querySelectorAll('.gap-card')).toHaveLength(3);
  await click(button('查看 6 条证据')); expect(host.querySelectorAll('.signal-card')).toHaveLength(6);
});
it('shows empty actual-evidence results without generating unsupported gaps', async () => {
  await mount(); await navigate('Gaps'); await select('筛选数据性质', 'manual');
  expect(host.querySelectorAll('.gap-card')).toHaveLength(0); expect(host.textContent).toContain('当前条件下没有证据');
});
it('adds competitor and actual evidence, opens original link, persists and relinks gap', async () => {
  await mount(); await click(button('添加竞争产品'));
  const fill = (name: string, value: string) => { (host.querySelector(`[name="${name}"]`) as HTMLInputElement).value = value; };
  fill('name', 'Test Planner'); fill('website', 'https://example.com'); fill('category', 'Planning');
  await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(host.querySelectorAll('.competitor-card')).toHaveLength(5);
  await navigate('Signals'); await click(button('录入真实证据'));
  fill('source_url', 'https://example.com/issues/123'); fill('source_record_id', '123'); fill('timestamp', '2026-10-01T00:00:00Z'); fill('raw_evidence', 'My schedule changes every week.'); fill('gap_id', 'flexible-schedule');
  await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(host.querySelector('.evidence-detail .link-button')?.getAttribute('href')).toBe('https://example.com/issues/123');
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).signals).toHaveLength(17);
  const association = host.querySelector('.evidence-detail label:last-child select') as HTMLSelectElement;
  await act(async () => { association.value = 'portable-data'; association.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).signals.at(-1).gap_id).toBe('portable-data');
  await navigate('Gaps'); expect(host.querySelectorAll('.gap-card')).toHaveLength(1);
  expect(host.querySelector('.gap-card')?.textContent).toContain('离开产品时，保留完整数据');
});
it('preserves unreadable storage until explicit action and reports persistence failures', async () => {
  localStorage.setItem(STORAGE_KEY, 'broken'); await mount();
  expect(host.textContent).toContain('原存储暂未覆盖'); expect(localStorage.getItem(STORAGE_KEY)).toBe('broken');
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  expect(saveWorkspace(createSampleWorkspace())).toContain('无法保存');
});
it('loads saved actual evidence after reopening', () => {
  const workspace = createSampleWorkspace(); workspace.signals[0]!.provenance = 'manual'; saveWorkspace(workspace);
  expect(loadWorkspace().workspace.signals[0]!.provenance).toBe('manual');
});

it('creates a new problem hypothesis and makes it available for evidence association', async () => {
  await mount(); await navigate('Gaps'); await click(button('新建 需求缺口'));
  for (const [name, value] of Object.entries({ title: 'Offline access', audience: 'Travelling developers', problem: 'Cannot work offline', hypothesis: 'Validate an offline queue', validation_question: 'Show the last time a disconnected workflow failed.' })) {
    (host.querySelector(`[name="${name}"]`) as HTMLInputElement).value = value;
  }
  await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(host.querySelectorAll('.gap-card')).toHaveLength(3);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).gaps).toHaveLength(4);
  await click(button('录入真实证据'));
  expect(host.querySelector('select[name="gap_id"]')?.textContent).toContain('Offline access');
});
