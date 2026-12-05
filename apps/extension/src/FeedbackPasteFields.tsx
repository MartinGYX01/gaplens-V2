import {useLocale} from './i18n';
import type {FeedbackUploadRow} from '@gaplens/adapters';
import {FeedbackUploadFields} from './FeedbackUploadFields';
export function FeedbackPasteFields({onTextChange,onRecordsChange,onReadingChange}:{onTextChange?:(text:string)=>void;onRecordsChange?:(rows:FeedbackUploadRow[])=>void;onReadingChange?:(reading:boolean)=>void}){
 const {language}=useLocale();const copy=(cn:string,en:string)=>language==='zh'?cn:en;
 const fields=<div className="paste-fields"><label>{copy('粘贴一条评论原文','Paste one original comment')}<textarea name="raw_feedback" aria-label={copy('反馈原文','Original feedback')} maxLength={20000} rows={5} placeholder={copy('粘贴实际用户反馈。多段文字作为同一条记录，不自动编造评论或作者。','Paste actual feedback. Paragraphs remain one record; comments or authors are never invented.')} onChange={e=>onTextChange?.(e.target.value)}/></label><div className="paste-meta"><label>{copy('原文日期（可选）','Publication date (optional)')}<input name="published_date" type="date"/></label><label>{copy('原文作者（可选）','Source author (optional)')}<input name="feedback_author" maxLength={100}/></label></div><p>{copy('日期不知道就留空，报告会显示“发布日期未知”。一条原文生成一条记录。','Leave an unknown date blank; the report displays “Publication date unknown”. One original becomes one record.')}</p></div>;
 return onRecordsChange?<div className="feedback-input"><FeedbackUploadFields onRecordsChange={onRecordsChange} onReadingChange={onReadingChange}/><details className="manual-paste"><summary>{copy('直接粘贴（不用文件）','Paste directly (no file needed)')}</summary>{fields}</details></div>:fields;
}
