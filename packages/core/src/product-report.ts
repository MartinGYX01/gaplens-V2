import type { Competitor, EvidenceSignal } from '@gaplens/types';
import { dedupeSignals } from './intelligence';
const themes=[
 {id:'control',zh:'账号依赖与自主控制',en:'Account dependency and control',regex:/注册|离线验证|绑定.{0,6}(?:帐号|账号|账户)|(?:帐号|账号|账户).{0,10}(?:依赖|登录)|\b(?:registration|account dependency|account required|sign.?in requirement|lock.?in)\b/i,
 zhAction:'验证用户能否在保留现有笔记工作流的情况下，清楚掌握第三方同步的账号、授权与服务依赖。',enAction:'Test whether users can understand account, licensing and service dependencies without abandoning their existing note workflow.',
 audience:['使用自有同步服务、重视本地控制的用户（场景推断）','Users with their own sync service who value local control (inferred scenario)'],
 mvp:['先做同步依赖检查与配置解释：哪些步骤需要账号、断网后哪些操作可用、数据怎样恢复。只读诊断，不改动授权机制。','Start with read-only sync dependency diagnostics: account requirements, offline behavior and recovery. Do not change licensing mechanisms.'],
 test:['让有自建同步经验的用户对照当前版本走完配置、断网与恢复任务。记录失败步骤和补救耗时，再测试诊断原型是否减少这些操作。','Have users with self-hosted sync experience configure, disconnect and recover using the current version. Compare failed steps and repair time with a diagnostic prototype.'],
 boundary:['讨论中的价格与登录规则可能已变化。先核对当前版本；对授权不满不等于会购买另一款笔记软件。','Pricing and login rules may have changed. Verify the current version; licensing objections do not establish demand for another note app.']},
 {id:'migration',zh:'数据迁移与导出',en:'Migration and export',regex:/\b(export|import|migration|migrate|attachment|attachments|backup)\b|导出|导入|迁移|备份/i,
 zhAction:'先验证一个具体迁移路径，检查内容、链接与附件是否完整保留。',enAction:'Test one specific migration path and check whether content, links and attachments survive.',
 audience:['正在更换工具或需要定期备份的用户（场景推断）','Users changing tools or maintaining backups (inferred scenario)'],
 mvp:['为原文提到的迁移路径做一个导出检查器：文件数量、失效链接、缺失附件与修复清单。先处理一种格式。','Build an export checker for the reported path: file counts, broken links, missing attachments and repair steps. Support one format first.'],
 test:['用用户自己的小型笔记库迁移一次，逐项比对结果；让用户尝试检查器，记录漏检和手工修复时间。','Migrate a small user-owned collection, compare results item by item and measure missed defects and manual repair time with the checker.'],
 boundary:['迁移痛点可能只发生一次。先区分一次性工具与持续订阅价值，再决定收费方式。','Migration may be a one-off task. Distinguish one-time utility from recurring value before choosing a pricing model.']},
 {id:'sync',zh:'同步与数据可靠性',en:'Sync and data reliability',regex:/sync|lost|loss|conflict|encrypt|同步|丢失|冲突|加密/i,
 zhAction:'优先解决错误无法被发现、解释或恢复的具体环节。',enAction:'Focus on the specific failure that users cannot detect, explain or recover from.',
 audience:['跨设备工作且需要恢复数据的用户（场景推断）','Cross-device users who need data recovery (inferred scenario)'],
 mvp:['做同步状态时间线、冲突预览与只读恢复检查。先覆盖原文中的设备组合，不承诺跨所有设备兼容。','Prototype a sync timeline, conflict preview and read-only recovery checks for the device combination in the report.'],
 test:['备份测试数据后复现断网、重复编辑和重新连接；比较原方案与原型的发现时间、恢复耗时和数据完整性。','With backed-up test data, reproduce disconnection, concurrent edits and reconnection. Compare detection time, recovery time and data integrity.'],
 boundary:['数据丢失风险要求可恢复验证。单条报错无法证明所有用户都会遇到同一故障。','Validate recoverability before altering data. One error report does not establish a universal failure.']},
 {id:'performance',zh:'性能与使用阻力',en:'Performance and friction',regex:/slow|lag|crash|freeze|memory|performance|卡顿|慢|崩溃/i,
 zhAction:'复现反馈中的操作与数据规模，先确认等待或崩溃发生在哪里。',enAction:'Reproduce the reported operation and data size to locate waiting time or crashes.',
 audience:['相同设备、版本与数据规模下的用户（场景推断）','Users with matching devices, versions and data sizes (inferred scenario)'],
 mvp:['记录一次任务的耗时、内存与失败点，做针对该步骤的轻量优化或诊断，而不是完整替代产品。','Measure task duration, memory and failure points; build a focused optimization or diagnostic for that step.'],
 test:['在相同机器与数据集上重复任务，对照优化前后的耗时与失败次数，确认性能改善没有损害结果正确性。','Repeat the task on the same device and dataset. Compare duration and failures while checking output correctness.'],
 boundary:['性能受环境影响。没有复现之前，不把报错数量当作可付费市场。','Performance depends on environment. Without reproduction, error counts do not establish a paid market.']},
 {id:'cost',zh:'价格与付费价值',en:'Price and paid value',regex:/price|pay|cost|subscription|expensive|价格|付费|贵|订阅|定价|收费/i,
 zhAction:'区分用户反对价格、反对收费方式，还是愿意为明确结果付费。',enAction:'Separate objections to price, billing structure and willingness to pay for a concrete outcome.',
 audience:['讨论付费门槛与功能价值的用户（场景推断）','Users discussing payment barriers and feature value (inferred scenario)'],
 mvp:['把收费方案拆成具体交付与使用边界。先测试单项任务的一次性试用报价，明确包含什么、账号依赖及退出方式。','Define a concrete deliverable and usage boundaries. Test a one-off trial offer with clear inclusions, account requirements and exit options.'],
 test:['让用户对照现有替代办法完成同一任务，再呈现真实试用报价。记录接受、拒绝及其理由；价格讨论不能替代实际购买。','Compare the same task against existing alternatives, then present an actual trial offer. Record acceptance, rejection and reasons; discussion is not a purchase.'],
 boundary:['历史帖中的报价不是当前价格；作者说愿意付费也不是成交。不要据此预测收入。','Historical prices are not current prices, and stated willingness is not a transaction. Do not project revenue from it.']},
 {id:'integration',zh:'接口与 AI 集成',en:'API and AI integration',regex:/\b(provider|api|mcp|auth|authentication|timeout)\b|AI Chat|接口|网络超时/i,
 zhAction:'复现原文中的服务连接问题，定位配置与兼容性失败点。',enAction:'Reproduce the reported connection problem to locate setup and compatibility failures.',
 audience:['配置相同模型或外部服务的用户（场景推断）','Users configuring the same model or external service (inferred scenario)'],
 mvp:['做连接诊断：地址、权限、模型兼容性与超时提示；先支持原文中出现的一个服务。','Build connection diagnostics for endpoint, permissions, model compatibility and timeout errors. Support one reported service first.'],
 test:['用有效与失效配置分别走通请求，比较用户独立定位错误的时间与需要求助的次数。','Test valid and invalid configurations. Compare independent diagnosis time and requests for help.'],
 boundary:['服务政策和版本变化会影响结果。先核对实际配置，不把通用 AI 功能当作差异化价值。','Service policies and versions affect results. Verify actual configuration before proposing a general AI feature.']},
 {id:'workflow',zh:'工作流与功能适配',en:'Workflow and feature fit',regex:/\b(task|calendar|plugin|search|editor|schedule|markdown|menu|banner|table|keyboard|note|tag|fullscreen|toggle|render)\b|任务|日历|插件|搜索|编辑/i,
 zhAction:'从具体任务中找出重复操作与工具切换，而不是照抄完整功能列表。',enAction:'Locate repeated steps and tool switching in the concrete task.',
 audience:['遇到原文所述操作阻力的用户（场景推断）','Users experiencing the reported workflow friction (inferred scenario)'],
 mvp:['围绕一个任务做可点击的流程原型，保留现有工具，只减少最明确的重复步骤。','Prototype one task, retaining existing tools while removing the clearest repeated step.'],
 test:['请用户先按原流程操作，再使用原型；比较步骤、完成时间与出错点，并记录是否主动再用。','Compare the existing workflow and prototype on steps, completion time, errors and voluntary reuse.'],
 boundary:['功能请求并不等于高频需求。先记录真实发生频率与现有替代办法的成本。','Feature requests do not establish frequent demand. Measure recurrence and the cost of existing alternatives.']},
 {id:'other',zh:'其他待解释的反馈',en:'Other feedback to interpret',regex:/$^/,
 zhAction:'先确认原文在描述什么任务，避免把对话数量误当成痛点数量。',enAction:'Identify the actual task before treating discussion volume as pain.',audience:['原帖参与者，具体场景尚未识别','Discussion participants; scenario not yet identified'],mvp:['先整理复现步骤与实际结果，再确定是否存在可开发的改进。','Document reproduction steps and actual outcomes before proposing a feature.'],test:['请作者演示一次问题，并核对当前版本是否仍然出现。','Ask the author to demonstrate the problem and check it against the current version.'],boundary:['尚未识别出稳定的问题模式，不根据此组反馈定义产品。','No stable problem pattern identified; do not define a product from this group.']},
];
export type BehaviorKind='switching'|'workaround'|'money'|'counter';
/** Strip quoted replies and code only for inference. The stored original is never changed. */
export function authoredText(text:string){return text.replace(/```[\s\S]*?```/g,'').split(/\r?\n/).filter(l=>!/^\s*>/.test(l)).join('\n');}
const behaviorRules:Record<BehaviorKind,RegExp>={
 switching:/\bI (?:have )?(?:switched|stopped using|left|moved to)|我.{0,25}卖了.{0,12}买|我.{0,15}(?:换成|转到|放弃使用|不再使用|选择其他|选择别的)|我.{0,10}还不如.{0,8}选择/i,
 workaround:/\bI (?:wrote|use|manually|have to)|手动|不再更新|停留在.{0,15}版本|自己.{0,6}脚本|临时.{0,6}(?:解决|办法)/i,
 money:/我.{0,8}(?<!不|没)愿意(?:付费|付款)|\bI (?:would pay|am willing to pay|paid|bought)|已购买|已经付费|我.{0,10}(?:买了|购买了)|不超.{0,8}(?:还可以|能接受)/i,
 counter:/不算贵|觉得.{0,8}合理|价格合理.{0,10}接受|没有.{0,8}不合理|哪里不合理|早就(?:表明|说明|说了)|一开始就说明|意义不大|\bworks for me|worth the price|reasonable price/i,
};
export function behaviorEvidence(records:EvidenceSignal[],kind:BehaviorKind){return records.flatMap(record=>{
 const text=authoredText(record.raw_evidence);const match=behaviorRules[kind].exec(text);if(!match)return [];
 // A question or a negated phrase does not establish willingness or first-person adoption.
 const start=Math.max(0,match.index-50),end=Math.min(text.length,match.index+match[0].length+120);
 const quote=text.slice(start,end).trim();if(kind==='money'&&/没说我不愿意|不愿意付费|不愿意付款|你会愿意|would you pay/i.test(quote))return [];
 return [{record,quote}];
});}
export function threadKey(record:EvidenceSignal){try {const u=new URL(record.source_url);u.hash='';return record.source+':'+u.href;}catch{return record.source+':'+record.source_record_id;}}
export function evidenceStats(records:EvidenceSignal[]){const dates=records.map(s=>s.timestamp).filter(Boolean).sort();return {unknownDates:records.filter(s=>!s.timestamp).length,authors:new Set(records.filter(s=>s.author_id).map(s=>s.source+':'+s.author_id)).size,unknownAuthors:records.filter(s=>!s.author_id).length,threads:new Set(records.map(threadKey)).size,first:dates[0]?.slice(0,10)||'',last:dates.at(-1)?.slice(0,10)||''};}
export function createProductReport(product:Competitor,signals:EvidenceSignal[],language:'zh'|'en'){
 const records=signals.filter(s=>s.competitor_id===product.id);const real=records.filter(s=>s.provenance!=='sample');const used=real.length?real:records;
 const excluded=used.filter(s=>/read this before submitting|contributing guidelines|contribution guide|security policy/i.test(s.raw_evidence.split('\n')[0]||''));const eligible=used.filter(s=>!excluded.includes(s));
 const buckets=new Map(themes.map(t=>[t.id,[] as EvidenceSignal[]]));
 const cleanText=(s:EvidenceSignal)=>authoredText(s.raw_evidence).replace(/https?:\/\/\S+/g,'').replace(/^.*(?:import .* from |export (?:function|const|default)|Operating system|Joplin version|Desktop version info).*$/gm,'');
 const classify=(s:EvidenceSignal)=>{const text=cleanText(s);const title=text.split('\n')[0]||'';return themes.find(t=>t.regex.test(title))||themes.find(t=>t.regex.test(text))||themes.at(-1)!;};
 // Comments in a collected issue belong to that discussion; a price reply is not a separate sync defect.
 const threadThemes=new Map<string,typeof themes[number]>();
 for(const s of eligible)if(s.source==='GitHub'&&/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+\/?$/.test(s.source_url))threadThemes.set(threadKey(s),classify(s));
 for(const record of eligible){const theme=threadThemes.get(threadKey(record))||classify(record);buckets.get(theme.id)!.push(record);}

 const zh=language==='zh',idx=zh?0:1;
 const clusters=themes.map(theme=>{const evidence=buckets.get(theme.id)!;const context=[...new Set(evidence.slice(0,1).flatMap(s=>cleanText(s).match(/S3|WebDAV|Wayland|Android|Markdown|OpenAI|Obsidian/gi)||[]))].slice(0,3).join(' / ');return {context,id:theme.id,title:zh?theme.zh:theme.en,action:zh?theme.zhAction:theme.enAction,audience:theme.audience[idx]!,mvp:theme.mvp[idx]!,test:theme.test[idx]!,boundary:theme.boundary[idx]!,evidence,stats:evidenceStats(evidence)};}).filter(c=>c.evidence.length).sort((a,b)=>(a.id==='other'?1:0)-(b.id==='other'?1:0)||b.evidence.length-a.evidence.length);
 const behaviors={switching:behaviorEvidence(eligible,'switching'),workaround:behaviorEvidence(eligible,'workaround'),money:behaviorEvidence(eligible,'money'),counter:behaviorEvidence(eligible,'counter')};
 return {manual:eligible.filter(s=>s.provenance==='manual').length,product,records:eligible,excluded:excluded.length,clusters,behaviors,stats:evidenceStats(eligible),sample:used.length>0&&!real.length,pending:eligible.filter(s=>s.review_status==='pending').length,sources:[...new Set(eligible.map(s=>s.source))],counts:{pain:eligible.filter(s=>s.signal_type==='pain').length,switching:behaviors.switching.length,workaround:behaviors.workaround.length,money:behaviors.money.length}};
}
export function reportExcerpt(text:string){const title=text.split('\n')[0]||'';const behavior=text.match(/### (?:Current behavio[u]?r|Describe the problem)\s*\n([\s\S]*?)(?=\n### |$)/i)?.[1]?.trim();const excerpt=behavior?title+'\n…\n'+behavior:text;return excerpt.length>380?excerpt.slice(0,380)+'…':excerpt;}
export function productReportMarkdown(report:ReturnType<typeof createProductReport>,language:'zh'|'en'){
 const zh=language==='zh';const lines=[`# ${report.product.name}`,zh?'竞争研究报告':'Competitive research report',report.stats.first?`${report.stats.first} — ${report.stats.last}`:(zh?'发布日期未知':'Publication dates unknown'),`${report.records.length} ${zh?'条反馈':'records'} · ${report.stats.authors} ${zh?'来源内作者':'source-scoped authors'} · ${report.stats.threads} ${zh?'讨论链接':'discussion URLs'}`,zh?'分类与建议为可追溯的规则初稿；历史记录不能证明当前需求。':'Classifications and recommendations are traceable rule-based drafts; historical records do not prove current demand.'];
 for(const kind of ['switching','workaround','money','counter'] as const){const labels=zh?{switching:'迁移意向',workaround:'替代办法',money:'付费表达（不是成交）',counter:'不同意见'}:{switching:'Switching intent',workaround:'Workarounds',money:'Payment expressions (not transactions)',counter:'Different views'};lines.push(`\n## ${labels[kind]} · ${report.behaviors[kind].length}`,...report.behaviors[kind].map(x=>`${x.quote}\n${x.record.author_id||'—'} · ${x.record.timestamp.slice(0,10)||(zh?'发布日期未知':'Publication date unknown')}\n${x.record.source_url}`));}
 for(const c of report.clusters)lines.push(`\n## ${c.title}`,c.action,`\n${c.audience}`,c.mvp,c.test,c.boundary,...c.evidence.map(s=>`\n### ${s.author_id||'—'} · ${(s.timestamp.slice(0,10)||(zh?'发布日期未知':'Publication date unknown'))}\n${s.raw_evidence}\n\n${s.source_url}`));
 return lines.join('\n\n');
}

/** Refresh connector originals while retaining stable evidence links and user associations. */
export function mergeReportFeedback(existing:EvidenceSignal[],incoming:EvidenceSignal[]){
 const merged=existing.map(old=>{const next=incoming.find(s=>s.competitor_id===old.competitor_id&&s.source===old.source&&s.source_record_id===old.source_record_id);if(!next||old.provenance!=='connector')return old;
 if(next.raw_evidence===old.raw_evidence)return {...old,captured_at:next.captured_at};
 return {...next,id:old.id,gap_id:old.gap_id,review_status:'pending' as const};});
 return dedupeSignals([...merged,...incoming]);
}
