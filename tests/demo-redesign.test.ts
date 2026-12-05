import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { App } from '../apps/extension/entrypoints/sidepanel/App';
import { exampleStudy } from '../apps/extension/src/studio-examples';
import { creatorMarkdown } from '../apps/extension/src/creator-export';
import { STORAGE_KEY } from '../apps/extension/src/workspace-storage';
let host: HTMLDivElement, root: Root;
beforeEach(() => {
  history.replaceState(null, '', '/'); localStorage.clear();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ providers: [], social: [], platforms: [] }));
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });
const mount = async () => act(async () => root.render(createElement(App)));
const click = async (selector: string) => act(async () => host.querySelector<HTMLButtonElement>(selector)!.click());
it('opens scoped competitor research in one click and preserves unrelated studies', async () => {
  await mount(); await click('.s-workflow-card'); await click('.s-case');
  expect(host.querySelector('.product-report')).not.toBeNull();
  expect(host.querySelectorAll('.research-matrix thead th')).toHaveLength(5);
  expect(host.querySelector('.research-matrix')?.textContent).toContain('Motion');
  await click('.s-product-heading button');
  await click('.s-case:nth-child(2)');
  expect(host.querySelector('.report-title')?.textContent).toContain('subscription');
  expect(host.querySelectorAll('.research-matrix thead th')).toHaveLength(2);
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).competitors.some((c: {id:string}) => c.id === 'motion')).toBe(true);
});
it('a product-selected landing can still launch a creator case and restore its route', async () => {
  await mount(); await click('.s-workflow-card'); await click('.s-hero-actions button');
  expect(host.querySelector('.s-study-number')?.textContent).toContain('60');
  expect(host.querySelector('.product-report')).toBeNull();
  expect(new URL(location.href).searchParams.has('workflow')).toBe(false);
  await act(async () => root.unmount()); root=createRoot(host); await mount();
  expect(host.querySelector('.s-study-number')?.textContent).toContain('60');
});
it('print reveals original evidence sections and restores the previous open state', async () => {
  history.replaceState(null,'','/?compare=demo'); await mount();
  const details=host.querySelector<HTMLDetailsElement>('#comparison-report .v-all-originals:not([open])')!;
  expect(details).not.toBeNull();
  await act(async () => window.dispatchEvent(new Event('beforeprint')));
  expect(details.open).toBe(true);
  await act(async () => window.dispatchEvent(new Event('afterprint')));
  expect(details.open).toBe(false);
});
it('export retains every original and resolves all generated evidence anchors', () => {
  const d=exampleStudy('creator-tutorial');
  const markdown=creatorMarkdown({id:d.product.id,name:d.product.name,post:d.study.post,signals:d.signals,sample:true,coverage:d.study.coverage},s=>s);
  for(const signal of d.signals) expect(markdown).toContain(signal.raw_evidence);
  const links=[...markdown.matchAll(/\]\(#([^)]*)\)/g)].map(m=>m[1]);
  expect(links.length).toBeGreaterThan(4);
  for(const id of links) expect(markdown).toContain(`<a id="${id}"></a>`);
  expect(markdown).toContain('60 / 60');
  expect(markdown).toContain('not market findings');
});
