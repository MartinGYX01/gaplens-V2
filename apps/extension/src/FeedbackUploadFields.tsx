import {useEffect,useRef,useState} from 'react';
import {FeedbackUploadError,parseFeedbackUpload,type FeedbackUploadRow} from '@gaplens/adapters';
import {useLocale} from './i18n';

export function FeedbackUploadFields({onRecordsChange,onReadingChange}:{onRecordsChange:(rows:FeedbackUploadRow[])=>void;onReadingChange?:(reading:boolean)=>void}){
  const {language}=useLocale();const copy=(cn:string,en:string)=>language==='zh'?cn:en;
  const [rows,setRows]=useState<FeedbackUploadRow[]>([]);
  const [filename,setFilename]=useState('');const [error,setError]=useState<{code:string;row?:number}|null>(null);const [reading,setReading]=useState(false);
  const run=useRef(0);
  useEffect(()=>()=>{run.current++;},[]);
  const messages:Record<string,string>={
    type:copy('请选择 .txt 评论文本或 .csv 评论表格；截图、PDF 和 Excel 文件暂不支持。','Choose .txt comment text or a .csv table. Images, PDFs and Excel files are not supported yet.'),
    size:copy('文件不能超过 5 MB，请拆分后上传。','Files must be 5 MB or smaller. Split this file before uploading.'),
    encoding:copy('文件编码无法读取，请另存为 UTF-8 文本或 CSV UTF-8。','Save the file as UTF-8 text or CSV UTF-8.'),
    empty:copy('没有找到评论内容。模板需要填入真实评论后再上传。','No comments found. Fill the template with actual comments before uploading.'),
    headers:copy('表格需要“评论”列。请使用模板，每条评论填写一行。','The table needs a “comment” column. Use the template and put one comment in each row.'),
    columns:copy('表格列数不一致。含逗号或换行的评论请放在同一个单元格，再导出 CSV UTF-8。','Column counts differ. Keep commas and line breaks inside the same spreadsheet cell, then export CSV UTF-8.'),
    missing_text:copy('评论内容为空，请补上原文或删除该行。','A comment is empty. Add its original text or remove that row.'),
    csv:copy('表格格式无法读取，请通过表格软件重新导出 CSV UTF-8。','CSV formatting is invalid. Export it again as CSV UTF-8 from your spreadsheet app.'),
    count:copy('一次最多上传 500 条评论，请拆分文件。','Upload up to 500 comments at once. Split this file.'),
    length:copy('单条评论超过 20000 字，请核对是否混入了整篇文章。','One comment exceeds 20,000 characters. Check whether it includes a whole article.'),
    author:copy('作者名称不能超过 100 字。','Author names must be 100 characters or fewer.'),
    url:copy('来源链接需要有效的 HTTPS 地址。链接留空时使用上方帖子或视频链接。','Use a valid HTTPS source URL. A blank cell uses the post or video URL above.'),
    date:copy('日期请填写 YYYY-MM-DD，不能是未来日期；不知道就留空。','Use YYYY-MM-DD with no future dates. Leave unknown dates blank.'),
    read:copy('文件未能读取，请重新选择文件。','Could not read the file. Select it again.'),
  };
  async function select(file?:File){
    const token=++run.current;setRows([]);setFilename('');setError(null);onRecordsChange([]);if(!file){setReading(false);onReadingChange?.(false);return;}
    setReading(true);onReadingChange?.(true);
    try{
      if(!/\.(txt|csv)$/i.test(file.name))throw new FeedbackUploadError('type');
      if(file.size>5_000_000)throw new FeedbackUploadError('size');
      const parsed=parseFeedbackUpload(file.name,await file.text());if(token!==run.current)return;
      setRows(parsed);setFilename(file.name);onRecordsChange(parsed);
    }catch(e){if(token!==run.current)return;setError(e instanceof FeedbackUploadError?{code:e.code,row:e.row}:{code:'read'});}
    finally{if(token===run.current){setReading(false);onReadingChange?.(false);}}
  }
  function template(){const content=language==='zh'?'评论,作者,日期,链接\r\n':'comment,author,date,url\r\n';const url=URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=language==='zh'?'GapLens-评论模板.csv':'GapLens-comment-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return <section className="feedback-upload" aria-label={copy('上传评论','Upload comments')}>
    <div className="upload-heading"><h3>{copy('上传评论，生成这份报告','Upload comments for this report')}</h3><button type="button" onClick={template}>{copy('下载空白模板','Download blank template')}</button></div>
    <ol className="upload-steps"><li>{copy('打开原帖或视频，复制你想分析的评论。','Open the post or video and copy the comments you want to analyze.')}</li><li>{copy('保存成 .txt 文本，或填入模板并另存为 CSV UTF-8。','Save as .txt, or fill the template and save as CSV UTF-8.')}</li><li>{copy('选择文件，核对下面的预览，然后生成报告。','Select the file, review the preview, then generate the report.')}</li></ol>
    <label className="upload-picker">{copy('选择评论文件','Choose comment file')}<input type="file" accept=".txt,.csv,text/plain,text/csv" aria-label={copy('上传评论文件','Upload comment file')} onChange={e=>{void select(e.target.files?.[0]);e.target.value='';}}/></label>
    <p className="upload-format">{copy('支持 TXT / CSV · 最大 5 MB · 最多 500 条。TXT 默认作为一条原文；多条评论用单独一行的 --- 分隔。表格每行一条，作者、日期和链接可留空。文件在此浏览器读取，不会替换工作区。','TXT / CSV · Up to 5 MB and 500 records. TXT is one original unless comments are separated by a line containing ---. Use one comment per CSV row; author, date and URL are optional. Files are read in this browser and do not replace the workspace.')}</p>
    {reading&&<p role="status">{copy('正在读取文件…','Reading file…')}</p>}
    {error&&<p className="upload-error" role="alert">{error.row&&copy(`第 ${error.row} 行：`,`Row ${error.row}: `)}{messages[error.code]||messages.read}</p>}
    {rows.length>0&&<div className="upload-preview"><div><strong data-original>{filename}</strong><span>{copy(`已读取 ${rows.length} 条评论，尚未保存`,`Read ${rows.length} comments; not saved yet`)}</span><button type="button" onClick={()=>{run.current++;setRows([]);setFilename('');onRecordsChange([]);}}>{copy('移除文件','Remove file')}</button></div><ul>{rows.slice(0,3).map((r,i)=><li key={i}><span>{i+1}</span><p data-original>{r.text.length>220?r.text.slice(0,220)+'…':r.text}</p></li>)}</ul>{rows.length>3&&<p>{copy(`另有 ${rows.length-3} 条，将一起加入报告`,`${rows.length-3} more comment${rows.length-3===1?'':'s'} will also be added`)}</p>}</div>}
  </section>;
}
