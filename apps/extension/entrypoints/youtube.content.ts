import { defineContentScript } from 'wxt/utils/define-content-script';
import { browser } from 'wxt/browser';
import { YouTubeAdapter,GET_LOADED_COMMENTS,readLoadedYouTubeComments,captureVisibleYouTubeComments,parseYouTubeUrl } from '@gaplens/adapters';
import { contentFingerprint, identifyContent } from '@gaplens/core';
import { CONTENT_CHANGED, GET_CONTENT, type ContentResponse } from '@gaplens/types';
export default defineContentScript({
  matches: ['https://*.youtube.com/*'],
  main(ctx) {
    const adapters = [new YouTubeAdapter()];let captureController:AbortController|null=null;ctx.onInvalidated(()=>captureController?.abort());
    const read = (): ContentResponse => ({ content: identifyContent({ url: location.href, document }, adapters) });
    const onMessage = (message: unknown, _sender: unknown, sendResponse: (response: unknown) => void) => {
      if (typeof message === 'object' && message !== null && 'type' in message && message.type === GET_CONTENT) {
        sendResponse(read());
      } else if(typeof message==='object'&&message!==null&&'type' in message&&message.type===GET_LOADED_COMMENTS){
        if(!('videoId' in message)||message.videoId!==parseYouTubeUrl(location.href)?.videoId){sendResponse(null);return;}
        const videoId=message.videoId;captureController?.abort();captureController=new AbortController();
        void captureVisibleYouTubeComments(location.href,document,{loadMore:'loadMore' in message&&message.loadMore===true,signal:captureController.signal,isCurrent:()=>!ctx.isInvalid&&parseYouTubeUrl(location.href)?.videoId===videoId}).then(sendResponse).catch(()=>sendResponse(null));return true;
      }
    };
    browser.runtime.onMessage.addListener(onMessage);
    ctx.onInvalidated(() => browser.runtime.onMessage.removeListener(onMessage));
    let previous = '';
    const publish = () => {
      if (ctx.isInvalid) return;
      const snapshot = read();
      const next = contentFingerprint(snapshot.content);
      if (next === previous) return;
      previous = next;
      // No listener is expected when the panel is closed.
      void browser.runtime.sendMessage({ type: CONTENT_CHANGED }).catch(() => {});
    };
    ctx.addEventListener(window, 'wxt:locationchange', publish);
    ctx.addEventListener(document, 'yt-navigate-finish', publish);
    // Late DOM updates can follow URL navigation. Poll metadata, never fetch comments.
    ctx.setInterval(publish, 1000);
    publish();
  },
});
