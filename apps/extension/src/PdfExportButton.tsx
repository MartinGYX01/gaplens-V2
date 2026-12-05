import { useState } from 'react';
import { useLocale } from './i18n';
import { requiresUnicodeFont, type BriefDocument } from './pdf-brief';
const fontUrl=new URL('./assets/fonts/GapLensSansSC-Regular.ttf',import.meta.url).href;
let fontPromise:Promise<Uint8Array>|undefined;
export function PdfExportButton({brief,disabled=false}:{brief:()=>BriefDocument;disabled?:boolean}) {
 const {language}=useLocale(),zh=language==='zh';
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 async function exportPdf(){
  if(busy)return;setBusy(true);setMessage('');setFailed(false);
  try {
   // Snapshot the current report before waiting; later study changes cannot contaminate the file.
   const document=brief();
   if(requiresUnicodeFont(document)&&!fontPromise)fontPromise=fetch(fontUrl).then(async r=>{if(!r.ok)throw Error('font');return new Uint8Array(await r.arrayBuffer());}).catch(e=>{fontPromise=undefined;throw e;});
   const [{renderBriefPdf},font]=await Promise.all([import('./pdf-render'),requiresUnicodeFont(document)?fontPromise:undefined]);
   const bytes=await renderBriefPdf(document,font),blob=new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),filename='GapLens-'+document.title.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,70)+'-'+document.language+'.pdf';
   // Inside a published claude.ai page, plain downloads are blocked; the page's downloads capability saves the file instead.
   const host=(globalThis as {claude?:{use?:(n:string)=>Promise<unknown>}}).claude;
   const downloads=host?.use?await host.use('downloads').catch(()=>null) as {save?:(f:{filename:string;data:Blob})=>Promise<unknown>}|null:null;
   if(downloads?.save){await downloads.save({filename,data:blob});}
   else{const url=URL.createObjectURL(blob),a=window.document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}setMessage(zh?'PDF 已生成，已开始下载。':'PDF ready. Download started.');
  } catch {setFailed(true);setMessage(zh?'PDF 未能生成，请重试。评论与报告已保留。':'PDF could not be created. Retry; your comments and report are retained.');}
  finally {setBusy(false);}
 }
 return <span className="s-pdf-export"><button type="button" className="s-pdf-button" disabled={disabled||busy} aria-busy={busy} onClick={()=>void exportPdf()}>
  {busy?<span className="s-pdf-spinner" aria-hidden="true"/>:<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/></svg>}
  {busy?(zh?'正在生成 PDF…':'Creating PDF…'):(zh?'下载精简 PDF':'Download PDF brief')}
 </button>{message&&<span className={'s-pdf-feedback'+(failed?' is-error':'')} role={failed?'alert':'status'}>{message}</span>}</span>;
}
