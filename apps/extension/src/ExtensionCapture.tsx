import {useEffect,useRef,useState} from 'react';
import {GET_LOADED_COMMENTS,parseYouTubeUrl,recordsToSignals} from '@gaplens/adapters';
import {isSocialStudy,type VideoStudyInput} from '@gaplens/core';
import type {SocialStudy} from '@gaplens/types';
import {useLocale} from './i18n';
export function isExtensionContext(){return ['chrome-extension:','moz-extension:'].includes(window.location.protocol);}
export function ExtensionCapture({onCapture}:{onCapture:(study:VideoStudyInput)=>void}){
 const {localize,t}=useLocale();const [loadMore,setLoadMore]=useState(true);const [capture,setCapture]=useState<SocialStudy|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const run=useRef(0);
 useEffect(()=>()=>{run.current++;},[]);
 if(!isExtensionContext())return null;
 async function read(){const ticket=++run.current;setBusy(true);setError('');setCapture(null);
  try{const {browser}=await import('wxt/browser');const [tab]=await browser.tabs.query({active:true,currentWindow:true});const parsed=tab?.url?parseYouTubeUrl(tab.url):null;if(!tab?.id||!parsed)throw Error('Open a YouTube watch page, load some comments, then capture again.');
   const response:unknown=await browser.tabs.sendMessage(tab.id,{type:GET_LOADED_COMMENTS,videoId:parsed.videoId,loadMore});const current=await browser.tabs.get(tab.id);if(ticket!==run.current)return;if(!isSocialStudy(response)||parseYouTubeUrl(response.post.url)?.videoId!==parsed.videoId||parseYouTubeUrl(current.url||'')?.videoId!==parsed.videoId)throw Error('The video changed or the page is not ready. Refresh YouTube and capture again.');setCapture(response);
  }catch(e){if(ticket===run.current)setError(e instanceof Error?e.message:'Could not connect to the page. Refresh YouTube after loading the extension.');}
  finally{if(ticket===run.current)setBusy(false);}
 }
 function analyze(){if(!capture?.records.length)return;const id=crypto.randomUUID();onCapture({id,name:capture.post.title,post:capture.post,signals:recordsToSignals('YouTube',capture.records,id,'connector'),sample:false,coverage:capture.coverage});setCapture(null);}
 return localize(<section className="s-extension-capture"><div><p className="s-kicker">FROM YOUR CURRENT TAB</p><h3>Read the comments already on the page.</h3><p>Open a YouTube watch page and scroll its comments first. Capture happens only when you press the button.</p></div><label className="s-auto-report"><input type="checkbox" checked={loadMore} onChange={e=>setLoadMore(e.target.checked)} disabled={busy}/>Load a visible comment sample before capture</label><p>May temporarily scroll the current tab, then restore your position. Up to 100 comments per capture; no promise of complete coverage.</p><button type="button" className="s-secondary" onClick={()=>void read()} disabled={busy}>{busy?'Waiting for loaded comments…':'Load & capture comments'}</button>{error&&<p role="alert">{t(error)}</p>}{capture&&<div className="s-capture-preview"><strong data-original>{capture.post.title}</strong><p>{capture.records.length} loaded comments captured. Review this sample before analyzing.</p>{capture.notices.map(n=><p key={n}>{n}</p>)}<ul>{capture.records.slice(0,3).map(r=><li key={r.id} data-original>{r.text}</li>)}</ul>{!capture.records.length?<p>No loaded comments found. Scroll the discussion and try again.</p>:<button type="button" className="s-primary" onClick={analyze}>Analyze this sample ↗</button>}<small>{capture.coverage}</small></div>}</section>);
}
