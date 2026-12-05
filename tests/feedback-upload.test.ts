import {act,createElement} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {FeedbackUploadError,parseFeedbackUpload,uploadedFeedbackRecords} from '@gaplens/adapters';
import {LegacyApp as App} from '../apps/extension/entrypoints/sidepanel/App';
import {createSampleWorkspace} from '@gaplens/core';
import {STORAGE_KEY} from '../apps/extension/src/workspace-storage';

const source='https://www.xiaohongshu.com/explore/upload-test';
const csv='\uFEFF评论,作者,日期,链接\r\n"手动导出,真的麻烦。",小王,2023-07-27,\r\n"我愿意付费获得完整示例。\n需要保留格式。",小李,,\r\n';
it('reads Chinese CSV, quotes, line breaks, blank metadata and fallback source without inventing dates',()=>{
  const rows=parseFeedbackUpload('评论.CSV',csv);expect(rows).toHaveLength(2);expect(rows[1]?.text).toContain('\n');
  const records=uploadedFeedbackRecords(rows,source);expect(records[0]).toMatchObject({author_id:'小王',timestamp:'2023-07-27T00:00:00.000Z',url:source});expect(records[1]).toMatchObject({timestamp:'',timestamp_status:'unknown'});
});
it('TXT paragraphs are one original unless an explicit separator is present',()=>{
  expect(parseFeedbackUpload('feedback.txt','第一段\n\n第二段')).toHaveLength(1);
  expect(parseFeedbackUpload('feedback.txt','第一条\r\n---\r\n第二条')).toHaveLength(2);
  expect(parseFeedbackUpload('feedback.csv','comment,author,date,url\n"He said ""manually""",,,')).toMatchObject([{text:'He said "manually"'}]);
});
it.each([
 ['file.png','image','type'],['empty.txt',' ','empty'],['template.csv','评论,作者,日期,链接\n','empty'],
 ['bad.csv','name\nexample','headers'],['bad.csv','评论,作者\ntext','columns'],['bad.csv','评论\n"unfinished','csv'],
 ['bad.csv','评论\n"closed"junk','csv'],['bad.csv','评论,作者\n,作者','missing_text'],
 ['bad.csv','评论,日期\ntext,2023-02-31','date'],['bad.csv','评论,日期\ntext,2099-01-01','date'],
 ['bad.csv','评论,链接\ntext,http://example.com','url'],['bad.csv','评论,链接\ntext,https://password:secret@example.com','url'],
 ['bad.txt','\uFFFD','encoding'],['bad.txt','\0','encoding'],['large.txt','x'.repeat(20001),'length'],
 ['many.txt',Array.from({length:501},()=> 'comment').join('\n---\n'),'count'],
])('rejects %s invalid content (%s) with %s without partial imports',(filename,content,code)=>{
  try{parseFeedbackUpload(filename,content);throw Error('should reject');}catch(e){expect(e).toBeInstanceOf(FeedbackUploadError);expect((e as FeedbackUploadError).code).toBe(code);}
});
it('per-row links take precedence and stable IDs allow repeat-upload deduplication',()=>{
  const rows=parseFeedbackUpload('data.csv','comment,url\ntext,https://www.bilibili.com/video/BVtest/#reply5');
  const a=uploadedFeedbackRecords(rows,source),b=uploadedFeedbackRecords(rows,source);expect(a).toEqual(b);expect(a[0]?.url).toContain('bilibili');
});

let host:HTMLDivElement,root:Root;
beforeEach(()=>{localStorage.clear();Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});host=document.createElement('div');document.body.append(host);root=createRoot(host);vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({providers:[],platforms:[]}));});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.restoreAllMocks();});
async function mount(){await act(async()=>root.render(createElement(App)));}
async function click(text:string){await act(async()=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent===text)!.click());}
async function fill(name:string,value:string){const input=host.querySelector<HTMLInputElement>(`[name="${name}"]`)!;await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));});}
async function upload(name:string,text:string,size=100){const input=host.querySelector<HTMLInputElement>('.feedback-upload input[type="file"]')!;await act(async()=>{Object.defineProperty(input,'files',{configurable:true,value:[{name,size,text:async()=>text}]});input.dispatchEvent(new Event('change',{bubbles:true}));});}
async function submit(){await act(async()=>host.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));}
function saved(){return JSON.parse(localStorage.getItem(STORAGE_KEY)!);}
function setup(){const w=createSampleWorkspace();w.competitors.unshift({id:'upload-product',name:'评论研究',website:source,category:'课程',tracking:true});localStorage.setItem(STORAGE_KEY,JSON.stringify(w));localStorage.setItem('gaplens:active-report','upload-product');return w;}

it('new product upload previews records before save and opens the generated report',async()=>{
  await mount();await click('+ 添加竞争产品');await fill('name','上传研究');await fill('website',source);await fill('category','课程');
  await upload('评论.csv',csv);expect(host.querySelector('.upload-preview')?.textContent).toContain('已读取 2 条');expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  await submit();expect(host.querySelector('.form-panel')).toBeNull();expect(host.querySelector('.report-lead')).not.toBeNull();
  const product=saved().competitors.find((c:any)=>c.name==='上传研究');const records=saved().signals.filter((s:any)=>s.competitor_id===product.id);expect(records).toHaveLength(2);expect(records[1].raw_evidence).toContain('\n');expect(vi.mocked(fetch).mock.calls.some(c=>c[0]==='/api/research')).toBe(false);
});
it('existing report merges uploads, retains unrelated data, survives refresh and deduplicates reuploads',async()=>{
  const w=setup();await mount();await upload('评论.csv',csv);await submit();expect(saved().signals).toHaveLength(w.signals.length+2);
  await upload('评论.csv',csv);await submit();expect(saved().signals).toHaveLength(w.signals.length+2);expect(host.querySelector('.report-paste')?.textContent).toContain('不重复计数');
  await act(async()=>root.unmount());root=createRoot(host);await mount();expect(host.querySelector('.report-metrics')?.textContent).toContain('2');expect(saved().competitors).toHaveLength(w.competitors.length);
});
it('invalid and oversized files do not alter saved data; remove disables empty submission',async()=>{
  const w=setup();await mount();await upload('wrong.png','');expect(host.querySelector('.upload-error')?.textContent).toContain('暂不支持');expect(saved()).toEqual(w);
  await upload('big.txt','text',5_000_001);expect(host.querySelector('.upload-error')?.textContent).toContain('5 MB');
  await upload('评论.csv',csv);await click('移除文件');expect(host.querySelector('.upload-preview')).toBeNull();expect(host.querySelector<HTMLButtonElement>('.report-paste .primary')?.disabled).toBe(true);await submit();expect(saved()).toEqual(w);
});
it('English upload guidance, errors and preview labels stay English while filenames and originals stay intact',async()=>{
  localStorage.setItem('gaplens:language','en');const w=setup();w.competitors[0]!.name='Upload Research';w.competitors[0]!.category='Courses';localStorage.setItem(STORAGE_KEY,JSON.stringify(w));await mount();
  await upload('截图.png','');expect(host.querySelector('.upload-error')?.textContent).toContain('not supported');await upload('中文评论.csv',csv);
  const panel=host.querySelector('.feedback-upload')!;const walker=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT);const residual:string[]=[];let n:Node|null;while(n=walker.nextNode())if(!n.parentElement?.closest('[data-original]')&&/[\u4e00-\u9fff]/.test(n.textContent||''))residual.push(n.textContent!);expect(residual).toEqual([]);expect(panel.textContent).toContain('中文评论.csv');
});

it('a late file read cannot replace a newer selection',async()=>{
  setup();await mount();let finish!:(text:string)=>void;
  const pending=new Promise<string>(resolve=>{finish=resolve;});const input=host.querySelector<HTMLInputElement>('.feedback-upload input[type="file"]')!;
  await act(async()=>{Object.defineProperty(input,'files',{configurable:true,value:[{name:'slow.txt',size:10,text:()=>pending}]});input.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(host.querySelector<HTMLButtonElement>('.report-paste .primary')?.disabled).toBe(true);
  await upload('new.txt','手动整理新的内容。');await act(async()=>finish('过期内容'));
  expect(host.querySelector('.upload-preview')?.textContent).toContain('新的内容');expect(host.querySelector('.upload-preview')?.textContent).not.toContain('过期内容');
});
it('upload errors follow the selected language after switching',async()=>{
  setup();await mount();await upload('bad.png','');expect(host.querySelector('.upload-error')?.textContent).toContain('暂不支持');
  const picker=host.querySelector<HTMLSelectElement>('select[aria-label="界面语言"]')!;
  await act(async()=>{picker.value='en';picker.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(host.querySelector('.upload-error')?.textContent).toContain('not supported');expect(host.querySelector('.upload-error')?.textContent).not.toMatch(/[\u4e00-\u9fff]/);
});

it('a failed automatic lookup offers inline upload without navigating to data tools',async()=>{
  const w=setup();w.competitors[0]!.website='https://product.example/';localStorage.setItem(STORAGE_KEY,JSON.stringify(w));await mount();
  expect(host.querySelector('.report-start')?.textContent).toContain('上传评论');expect(host.querySelector('.report-paste .feedback-upload')).not.toBeNull();
  await upload('feedback.txt','手动整理笔记很麻烦。');await submit();expect(host.querySelector('.report-lead')).not.toBeNull();expect(saved().signals.filter((s:any)=>s.competitor_id==='upload-product')).toHaveLength(1);
});
