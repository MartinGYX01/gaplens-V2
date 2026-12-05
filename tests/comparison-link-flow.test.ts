import {act,createElement} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {VideoComparison} from '../apps/extension/src/VideoComparison';
import {LocaleProvider} from '../apps/extension/src/i18n';
import {createPastedRecord,recordsToSignals} from '@gaplens/adapters';
import type {VideoStudyInput} from '@gaplens/core';
const aUrl='https://www.youtube.com/watch?v=aaaaaaaaaaa',bUrl='https://www.youtube.com/watch?v=bbbbbbbbbbb';
const a:VideoStudyInput={id:'saved-a',name:'Starting video',post:{platform:'YouTube',url:aUrl,title:'Starting video',creator:'A',description:''},signals:recordsToSignals('YouTube',[createPastedRecord('Where is the source code?',aUrl)],'saved-a','manual'),sample:false,coverage:'Saved sample'};
const response=(records=true)=>({mode:'live',post:{platform:'YouTube',url:bUrl,title:'Comparison video',creator:'B',description:''},records:records?[{id:'comment-b',text:'Please show deployment.',url:bUrl+'&lc=comment-b',timestamp:'',timestamp_status:'unknown',author_id:'viewer-b',author_role:'audience'}]:[],access:records?'collected':'metadata_only',metadata_status:'collected',coverage:records?'1 actual comment':'No comments retrieved',notices:records?[]:['This video has no accessible public comments.'],fetched_at:new Date().toISOString()});
let host:HTMLDivElement,root:Root;
beforeEach(()=>{localStorage.clear();history.replaceState(null,'','/');Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();});
const fill=async(value:string)=>act(async()=>{const e=host.querySelector<HTMLInputElement>('[aria-label="Video B URL"]')!;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));});
it('Generate comparison fetches a new second link automatically before building the report',async()=>{
 const fetcher=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json(response()));const save=vi.fn((values:VideoStudyInput[])=>values);
 await act(async()=>root.render(createElement(LocaleProvider,null,createElement(VideoComparison,{studies:[a],active:a.id,onSave:save}))));await fill(bUrl);
 await act(async()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent?.includes('Generate comparison report'))!.click());
 // Collected studies may also request public captions for the joint analysis; count only comment collection.
 const research=fetcher.mock.calls.filter(([u])=>u==='/api/social/research');expect(research).toHaveLength(1);expect(JSON.parse(String(research[0]?.[1]?.body)).url).toBe(bUrl);
 expect(save.mock.calls[0]?.[0].map(v=>v.signals.length)).toEqual([1,1]);expect(host.querySelector('.v-report')).not.toBeNull();
});
it('a second source with no audience comments cannot become a zero-versus-real report or overwrite saved studies',async()=>{
 vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json(response(false)));const save=vi.fn((values:VideoStudyInput[])=>values);
 await act(async()=>root.render(createElement(LocaleProvider,null,createElement(VideoComparison,{studies:[a],active:a.id,onSave:save}))));await fill(bUrl);
 await act(async()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent?.includes('Generate comparison report'))!.click());
 expect(save).not.toHaveBeenCalled();expect(host.querySelector('.v-report')).toBeNull();expect(host.querySelector('[role="alert"]')?.textContent).toContain('Video B');
});
it('reopens an old zero-comment B study and repairs it by fetching B rather than restoring the broken report',async()=>{
 const oldB={...a,id:'old-empty-b',name:'Old B',post:{...a.post,url:bUrl},signals:[]};
 localStorage.setItem('gaplens:creator-comparison:v1',JSON.stringify([a.id,oldB.id]));
 const fetcher=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json(response()));const save=vi.fn((values:VideoStudyInput[])=>values);
 await act(async()=>root.render(createElement(LocaleProvider,null,createElement(VideoComparison,{studies:[a,oldB],active:a.id,onSave:save}))));
 expect(host.querySelector('.v-report')).toBeNull();
 await act(async()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent?.includes('Generate comparison report'))!.click());
 expect(fetcher).toHaveBeenCalledTimes(1);expect(save.mock.calls[0]?.[0][1]?.signals).toHaveLength(1);
});
