import {parseFeedbackUpload,type FeedbackUploadRow} from './feedback-upload';
export type CommentLayout='auto'|'lines'|'blocks'|'single';
/** Preserve every word. Infer record boundaries, never invent authors or discard UI text. */
export function parseCommentClipboard(text:string,layout:CommentLayout='auto'):FeedbackUploadRow[]{
 if(text.length>200000)throw Error('Clipboard text must be 200,000 characters or smaller.');
 const input=text.replace(/\r\n?/g,'\n').trim();
 if(!input)return [];
 if(layout==='auto'&&/^(?:text|comment|content|评论|评论原文)(?:,|$)/i.test(input.split('\n')[0]||''))return parseFeedbackUpload('comments.csv',input);
 if(layout==='single')return parseFeedbackUpload('comments.csv','text\n"'+input.replace(/"/g,'""')+'"');
 const parts=layout==='auto'&&/^\s*---\s*$/m.test(input)?input.split(/^\s*---\s*$/m):layout==='blocks'||layout==='auto'&&/\n[ \t]*\n/.test(input)?input.split(/\n[ \t]*\n+/):input.split('\n');
 return parseFeedbackUpload('comments.txt',parts.filter(s=>s.trim()).join('\n---\n'));
}
