// @vitest-environment node
import { expect,it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { renderBriefPdf } from '../apps/extension/src/pdf-render';
import type { BriefDocument } from '../apps/extension/src/pdf-brief';
it('creates a compact searchable PDF for Chinese and long source evidence without missing-glyph crashes',async()=>{
 const brief:BriefDocument={title:'Python 评论洞察与下一步',language:'zh',mode:'AI 评论分析',source:'https://www.youtube.com/watch?v=rfscVS0vtbw',coverage:'已捕获 200 条评论',stats:[{label:'观众样本',value:'200'}],model:'Claude',aiReviewed:12,findings:[{title:'先核对视频中的具体步骤',why:'观众希望获得更清晰的操作步骤。',action:'核对原视频，再录制一个简短的示范并验证反馈。'.repeat(30),evidence:[{quote:'能否演示一下完整步骤？😀'.repeat(30),url:'https://www.youtube.com/watch?v=rfscVS0vtbw&lc=abc',label:'Viewer'}]}],caveat:'基于捕获的样本，不代表完整受众。'};
 const font=await readFile('apps/extension/src/assets/fonts/GapLensSansSC-Regular.ttf');
 const bytes=await renderBriefPdf(brief,font);
 expect(new TextDecoder().decode(bytes.slice(0,5))).toBe('%PDF-');
 const pdf=await PDFDocument.load(bytes);
 expect(pdf.getPageCount()).toBeLessThanOrEqual(3);
 expect(pdf.getTitle()).toBe('Python 评论洞察与下一步');
 expect(bytes.length).toBeGreaterThan(5000);
});
it('keeps a Latin-only brief small without downloading or embedding a CJK font',async()=>{
 const bytes=await renderBriefPdf({title:'Audience decisions',language:'en',mode:'AI analysis',source:'https://www.youtube.com/watch?v=rfscVS0vtbw',coverage:'Captured sample',stats:[],findings:[],caveat:'No supported changes.'});
 expect(bytes.length).toBeLessThan(100000);
 expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
});
