import {act,createElement} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {App} from '../apps/extension/entrypoints/sidepanel/App';
import {createSampleWorkspace} from '@gaplens/core';
import {recordsToSignals,createPastedRecord} from '@gaplens/adapters';
import {STORAGE_KEY} from '../apps/extension/src/workspace-storage';
let host:HTMLDivElement,root:Root;
const source='https://www.youtube.com/watch?v=e9WGaciZgsc';
const w=createSampleWorkspace();w.competitors=[{id:'phone',name:'Phone comparison',website:source,feedback_url:source,category:'Product research',tracking:false}];w.signals=recordsToSignals('YouTube',[createPastedRecord('The subscription is too expensive. I manually export files to a spreadsheet.',source)],'phone','manual');
beforeEach(()=>{localStorage.clear();history.replaceState(null,'','/?workflow=product');localStorage.setItem(STORAGE_KEY,JSON.stringify(w));localStorage.setItem('gaplens:studio-active','phone');Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();});
const mount=()=>act(async()=>root.render(createElement(App)));
const click=(text:string)=>act(async()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent?.includes(text))!.click());
it('pending real comments show traceable product hypotheses and an actionable AI entry without manual Gap linking',async()=>{
 vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({providers:[],platforms:[],social:[]}));await mount();await click('Next build recommendations');
 expect(host.querySelector('.product-advice')?.textContent).toContain('Product hypotheses');
 expect(host.querySelector('.product-advice')?.textContent).toContain('Migration and export');
 expect(host.querySelector('.recommendations-pane')?.textContent).not.toContain('还不能给出有依据');
 expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).signals[0]).toMatchObject({review_status:'pending',gap_id:null});
});
it('the product workflow uses connected Claude with a product prompt and displays its validated advice',async()=>{
 let submitted:any;
 vi.spyOn(globalThis,'fetch').mockImplementation(async(url,init)=>{
  if(String(url).includes('/api/capabilities'))return Response.json({providers:[{id:'claude-local',configured:true,model:'Claude'}],platforms:[],social:[]});
  submitted=JSON.parse(String(init?.body));return Response.json({provider:'claude-local',model:'Claude Test',analyzed_count:1,result:{classifications:[],recommendations:[{title:'Test an export checklist',rationale:'A user maintains an export workaround.',next_step:'Verify the original, then test an export checklist with one user.',evidence_ids:[w.signals[0]!.id]}]}});
 });
 await mount();await click('Generate AI product advice');
 expect(submitted.provider).toBe('claude-local');expect(submitted.profile.workflow).toBe('product');
 expect(host.querySelector('.product-advice')?.textContent).toContain('Test an export checklist');
 expect(host.querySelector('.product-advice')?.textContent).toContain('Claude Test');
 expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).signals[0]).toMatchObject({review_status:'pending',gap_id:null});
 await click('Next build recommendations');const input=host.querySelector<HTMLInputElement>('[aria-label="Target audience"]')!;
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'New audience');input.dispatchEvent(new Event('input',{bubbles:true}));});
 expect(host.querySelector('.product-advice')?.textContent).not.toContain('Test an export checklist');
});
