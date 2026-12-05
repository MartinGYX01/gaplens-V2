import { PDFDocument, PDFString, StandardFonts, rgb, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { requiresUnicodeFont, type BriefDocument } from './pdf-brief';
const ink=rgb(.08,.15,.11),muted=rgb(.34,.40,.36),green=rgb(.11,.21,.16),lime=rgb(.85,.94,.42),rule=rgb(.85,.88,.83),paper=rgb(.97,.98,.96);
const WIDTH=595.28,HEIGHT=841.89,MARGIN=44,CONTENT=WIDTH-MARGIN*2;
/** Searchable text, embedded CJK font, bounded excerpts and no external rendering service. */
export async function renderBriefPdf(brief:BriefDocument,fontBytes?:Uint8Array):Promise<Uint8Array> {
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 pdf.setTitle(brief.title);pdf.setAuthor('GapLens');pdf.setSubject(brief.mode);pdf.setCreator('GapLens');
 if(requiresUnicodeFont(brief)&&!fontBytes)throw Error('Unicode font is required.');
 const font=requiresUnicodeFont(brief)?await pdf.embedFont(fontBytes!,{subset:false}):await pdf.embedFont(StandardFonts.Helvetica);
 const characters=new Set(font.getCharacterSet());
 const clean=(text:string)=>Array.from(text.normalize('NFC').replace(/[\u0000-\u0008\u000B-\u001F]/g,'')).map(c=>characters.has(c.codePointAt(0)!)||c==='\n'?c:' ').join('');
 function lines(text:string,size:number,width:number,maxLines=100):string[]{
  const result:string[]=[];
  for(const paragraph of clean(text).split(/\n/)){
   let line='';
   // Keep words together, while allowing CJK and very long URLs to break safely.
   const tokens=paragraph.match(/[\u2E80-\uFFFF]|[^\s\u2E80-\uFFFF]+\s*|\s+/gu)||[''];
   for(const token of tokens){
    if(font.widthOfTextAtSize(line+token,size)<=width){line+=token;continue;}
    if(line.trim()){result.push(line.trim());line='';}
    for(const c of token){if(font.widthOfTextAtSize(line+c,size)>width&&line){result.push(line.trim());line='';}line+=c;}
   }
   if(line.trim())result.push(line.trim());
  }
  if(result.length>maxLines){result.length=maxLines;let last=result[maxLines-1]||'';while(font.widthOfTextAtSize(last+'…',size)>width)last=last.slice(0,-1);result[maxLines-1]=last+'…';}
  return result;
 }
 let page!:PDFPage,y=0;
 function addPage(){page=pdf.addPage([WIDTH,HEIGHT]);page.drawRectangle({x:0,y:HEIGHT-9,width:WIDTH,height:9,color:green});page.drawText('gaplens.',{x:MARGIN,y:HEIGHT-42,size:15,font,color:green});y=HEIGHT-76;}
 function text(value:string,size=10.5,color=ink,width=CONTENT,maxLines=100,x=MARGIN){const rows=lines(value,size,width,maxLines);for(const row of rows){page.drawText(row,{x,y:y-size,size,font,color});y-=size*1.5;}return rows.length;}
 function label(value:string){text(value,9,muted);y-=6;}
 function link(title:string,url:string){
  if(!/^https:\/\//.test(url))return;
  title=clean(title);
  const height=14;page.drawText(title,{x:MARGIN+14,y:y-9,size:8.5,font,color:green});
  const annotation=pdf.context.obj({Type:'Annot',Subtype:'Link',Rect:[MARGIN+14,y-height,MARGIN+14+Math.min(CONTENT-28,font.widthOfTextAtSize(title,8.5)),y+2],Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFString.of(url)}});
  page.node.addAnnot(pdf.context.register(annotation));y-=height;
 }
 const zh=brief.language==='zh';
 addPage();
 label(brief.mode+(brief.model?' · '+brief.model:''));
 if(brief.scope){text(brief.scope,8.5,muted,CONTENT,2);y-=4;}
 text(brief.title,23,ink,CONTENT,3);y-=16;
 const rowY=y,cell=CONTENT/Math.max(1,brief.stats.length);
 brief.stats.forEach((stat,index)=>{const x=MARGIN+index*cell;page.drawRectangle({x,y:rowY-62,width:cell-8,height:62,color:paper});page.drawText(stat.value,{x:x+12,y:rowY-28,size:23,font,color:green});page.drawText(clean(stat.label),{x:x+12,y:rowY-48,size:8.5,font,color:muted});});y=rowY-78;
 if(brief.aiReviewed){text(zh?`AI 实际分析 ${brief.aiReviewed} 条；总体指标来自完整捕获样本。`:`AI reviewed ${brief.aiReviewed} comments; totals describe the full captured sample.`,9,muted);y-=8;}
 label(zh?'关键发现':'Key findings');
 if(!brief.findings.length){text(zh?'当前样本没有足够证据支持具体改动。':'The current sample does not support a specific change.');y-=12;}
 for(const [index,finding] of brief.findings.entries()){
  const title=lines(finding.title,13,CONTENT-28,2),why=lines(finding.why,10,CONTENT-28,4),height=22+title.length*19.5+why.length*15+(finding.kind?13.5:0);
  if(y-height<110){addPage();label(zh?'关键发现（续）':'Key findings (continued)');}
  page.drawRectangle({x:MARGIN,y:y-height,width:CONTENT,height,color:paper});page.drawRectangle({x:MARGIN,y:y-height,width:4,height,color:lime});y-=10;
  if(finding.kind)text(finding.kind,8.5,muted,CONTENT-28,1,MARGIN+14);
  text(`${index+1}. ${finding.title}`,13,ink,CONTENT-28,2,MARGIN+14);y-=4;
  text(finding.why,10,muted,CONTENT-28,4,MARGIN+14);y-=20;
 }
 text(brief.coverage,8.5,muted,CONTENT,3);y-=8;text(brief.caveat,8.5,muted,CONTENT,3);
 if(brief.findings.length){addPage();label(zh?'下一步行动与原文证据':'Next actions & source evidence');}
 for(const [index,finding] of brief.findings.entries()){
  const joint=!!finding.transcript,cap=joint?6:9,action=lines(finding.action,10.5,CONTENT,cap),quote=lines(finding.evidence[0]?.quote||'',9.5,CONTENT-28,joint?2:3),tx=(finding.transcript||[]).reduce((n,t)=>n+lines(t.quote,9,CONTENT-28,2).length+1,0),lim=finding.limits?lines(finding.limits,8.5,CONTENT,2).length:0,height=66+action.length*15.75+quote.length*14.25+tx*13.5+lim*12.75+(tx?8:0);
  if(y-height<70){addPage();label(zh?'行动与证据（续）':'Actions & evidence (continued)');}
  text(`${index+1}. ${finding.title}`,12,green,CONTENT,2);y-=6;
  text(finding.action,10.5,ink,CONTENT,cap);y-=10;
  for(const source of finding.evidence.slice(0,2)) {
   const rows=lines('“'+source.quote+'”',9.5,CONTENT-28,joint?2:3);
   const h=rows.length*14.25+40;
   if(y-h<70){addPage();label(zh?'原文证据（续）':'Source evidence (continued)');}
   page.drawRectangle({x:MARGIN,y:y-h,width:CONTENT,height:h,color:paper});y-=8;
   text('“'+source.quote+'”',9.5,muted,CONTENT-28,joint?2:3,MARGIN+14);y-=5;
   const side=['A','B'].includes(source.label)?source.label+' · ':'';
   if(source.url)link(side+(zh?'打开原评论 ↗':'Open original comment ↗'),source.url);
   else text(zh?'虚构评论示例':'Illustrative comment',8,muted,CONTENT-28,1,MARGIN+14);
   y-=16;
  }
  for(const t of finding.transcript||[]){if(y-65<70){addPage();label(zh?'逐字稿证据（续）':'Transcript evidence (continued)');}text((t.time?'['+t.time+'] ':'')+'“'+t.quote+'”',9,muted,CONTENT-28,2,MARGIN+14);if(t.url)link(zh?'在视频中打开此时间点 ↗':'Open this moment in the video ↗',t.url);y-=2;}
  if(finding.limits){y-=2;text((zh?'需确认：':'Confirm: ')+finding.limits,8.5,muted,CONTENT,2);y-=4;}
  page.drawLine({start:{x:MARGIN,y},end:{x:WIDTH-MARGIN,y},thickness:.5,color:rule});y-=18;
 }
 if(brief.source&&y>110){link(zh?'打开来源视频 / 帖子 ↗':'Open source video / post ↗',brief.source);}
 const pages=pdf.getPages();pages.forEach((p,index)=>{p.drawLine({start:{x:MARGIN,y:42},end:{x:WIDTH-MARGIN,y:42},thickness:.5,color:rule});p.drawText('GapLens · '+(zh?'精简决策简报':'Decision brief'),{x:MARGIN,y:27,size:8,font,color:muted});p.drawText(`${index+1} / ${pages.length}`,{x:WIDTH-MARGIN-30,y:27,size:8,font,color:muted});});
 return pdf.save();
}
