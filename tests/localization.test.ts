import { act,createElement } from 'react';
import { createRoot,type Root } from 'react-dom/client';
import { beforeEach,afterEach,expect,it,vi } from 'vitest';
import { PLATFORM_ACCESS } from '../backend/intelligence/collectors';
import { LegacyApp as App } from '../apps/extension/entrypoints/sidepanel/App';
let host: HTMLDivElement; let root: Root;
beforeEach(()=>{localStorage.clear();localStorage.setItem('gaplens:language','en');Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});host=document.createElement('div');document.body.append(host);root=createRoot(host);vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({providers:[{id:'qwen',configured:false,model:'qwen-plus',region:'北京'}],platforms:PLATFORM_ACCESS}));});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();});
const click=async(node:HTMLElement)=>act(async()=>node.click());
function untranslated(){const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);let node:Node|null;const result:string[]=[];while(node=walker.nextNode()){const parent=node.parentElement;if(parent?.closest('[data-original]')||parent?.closest('option[value="zh"]'))continue; if(/[\u4e00-\u9fff]/.test(node.textContent||''))result.push(node.textContent!.trim());}for(const element of host.querySelectorAll('[placeholder],[title],[aria-label]')) for(const attr of ['placeholder','title','aria-label']) { const value=element.getAttribute(attr)||''; if(/[\u4e00-\u9fff]/.test(value))result.push(value); }return result.filter(Boolean);}
it('all four pages and system forms are fully English, keeping original excerpts intact',async()=>{
 await act(async()=>root.render(createElement(App)));
 expect(untranslated()).toEqual([]);
 for(const page of ['Signals','Gaps','Evidence']){await click(host.querySelector(`nav button[data-page="${page}"]`)!);expect(untranslated()).toEqual([]);}
 await click(Array.from(host.querySelectorAll('button')).find(b=>b.textContent?.includes('Add evidence'))!);expect(untranslated()).toEqual([]);
});
it('recommendations, source import and preference controls are fully English',async()=>{
 await act(async()=>root.render(createElement(App)));
 await click(Array.from(host.querySelectorAll('[role="tab"]')).find(b=>b.textContent?.includes('Next build'))! as HTMLElement);expect(untranslated()).toEqual([]);
 await click(Array.from(host.querySelectorAll('button')).find(b=>b.textContent?.includes('Close import'))!);expect(untranslated()).toEqual([]);
});
it('language changes persist, navigation labels change, source option values remain canonical',async()=>{
 await act(async()=>root.render(createElement(App)));
 const language=host.querySelector('select[aria-label="Interface language"]') as HTMLSelectElement;
 await act(async()=>{language.value='zh';language.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(localStorage.getItem('gaplens:language')).toBe('zh');expect(host.querySelector('nav')?.textContent).toContain('原文证据');expect(host.querySelector('nav')?.textContent).not.toContain('Evidence');
 await click(host.querySelector('nav button[data-page="Signals"]')!);
 expect(host.querySelector('option[value="Bilibili"]')?.textContent).toBe('哔哩哔哩');
});
