import {createPastedRecord, type ImportedRecord} from './evidence-import';

export interface FeedbackUploadRow {text:string; url:string; date:string; author:string}
export class FeedbackUploadError extends Error {
  constructor(public code:string, public row?:number) {super(code);}
}
const fail=(code:string,row?:number):never=>{throw new FeedbackUploadError(code,row);};

/** Text stays intact. Only an explicit separator or spreadsheet row creates a record. */
export function parseFeedbackUpload(filename:string, content:string):FeedbackUploadRow[] {
  const input=content.replace(/^\uFEFF/,'');
  if (/[\uFFFD\0]/.test(input)) fail('encoding');
  const extension=filename.toLowerCase().split('.').at(-1);
  let records:FeedbackUploadRow[];
  if(extension==='txt') records=input.split(/^\s*---\s*$/m).filter(x=>x.trim()).map(text=>({text:text.trim(),url:'',date:'',author:''}));
  else if(extension==='csv') {
    const table=csvRows(input);
    const header=table.shift()||fail('empty');
    const aliases:Record<string,keyof FeedbackUploadRow>={评论:'text',评论原文:'text',原文:'text',反馈:'text',text:'text',comment:'text',content:'text',作者:'author',昵称:'author',author:'author',日期:'date',发布日期:'date',date:'date',链接:'url',来源链接:'url',url:'url',source_url:'url'};
    const columns=header.map(h=>aliases[h.trim().toLowerCase()]);
    if(!columns.includes('text'))fail('headers');
    if(columns.some((x,i)=>x&&columns.indexOf(x)!==i))fail('headers');
    records=table.map((cells,i)=>{
      if(cells.length!==header.length)fail('columns',i+2);
      const record:FeedbackUploadRow={text:'',url:'',date:'',author:''};
      columns.forEach((key,j)=>{if(key)record[key]=cells[j]!.trim();});
      if(!record.text)fail('missing_text',i+2);
      return record;
    });
  } else fail('type');
  if(!records!.length)fail('empty');
  if(records!.length>500)fail('count');
  records!.forEach((record,i)=>{
    if(record.text.length>20000)fail('length',i+1);
    if(record.author.length>100)fail('author',i+1);
    try {createPastedRecord(record.text,record.url||'https://upload.invalid/',record.date,record.author);}
    catch {fail(record.url&&!validUrl(record.url)?'url':'date',i+1);}
  });
  return records!;
}

function validUrl(value:string){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}}
export function uploadedFeedbackRecords(rows:FeedbackUploadRow[],fallbackUrl:string):ImportedRecord[]{
  return rows.map((r,i)=>{const url=r.url||fallbackUrl;if(!validUrl(url))fail('url',i+1);return createPastedRecord(r.text,url,r.date,r.author);});
}

/** RFC-style comma/quote handling, including multiline comments and escaped quotes. */
function csvRows(input:string):string[][] {
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false,closed=false;
  const pushCell=()=>{row.push(cell);cell='';closed=false;};
  const pushRow=()=>{pushCell();if(row.some(x=>x.trim()))rows.push(row);row=[];if(rows.length>501)fail('count');};
  for(let i=0;i<input.length;i++){
    const c=input[i]!;
    if(quoted){if(c==='"'){if(input[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
    if(c==='"'){if(cell||closed)fail('csv');quoted=true;}
    else if(c===',')pushCell();
    else if(c==='\r'||c==='\n'){if(c==='\r'&&input[i+1]==='\n')i++;pushRow();}
    else {if(closed){if(c===' '||c==='\t')continue;fail('csv');}cell+=c;}
  }
  if(quoted)fail('csv');
  if(cell||row.length||closed)pushRow();
  return rows;
}
