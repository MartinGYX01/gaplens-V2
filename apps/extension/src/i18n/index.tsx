import {studioChinese,studioDynamicChinese} from './studio-zh';
import { createContext, useContext, useState, useEffect, isValidElement, cloneElement, Fragment, Children, type ReactNode, type ReactElement } from 'react';
type Language = 'zh' | 'en';
const Context = createContext<{ language: Language; setLanguage: (value: Language) => void }>({ language: 'zh', setLanguage: () => {} });
export function LocaleProvider({ children,defaultLanguage='en',forceLanguage }: { children: ReactNode; defaultLanguage?:Language;forceLanguage?:Language }) {
  const [language, change] = useState<Language>(() => { try { return forceLanguage || (localStorage.getItem('gaplens:language')==='en'?'en':localStorage.getItem('gaplens:language')==='zh'?'zh':defaultLanguage); } catch { return forceLanguage||defaultLanguage; } });
  useEffect(() => { document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'; document.title = language === 'zh' ? 'GapLens · 发现缺口，找到下一步' : 'GapLens · Find the gap. Make your next move.'; }, [language]);
  const setLanguage = (value: Language) => { change(value); try { localStorage.setItem('gaplens:language', value); } catch {} };
  return <Context.Provider value={{ language, setLanguage }}>{children}</Context.Provider>;
}
const englishToChinese: Record<string,string> = {
  Gap:'问题方向',Competitors:'竞争产品',Signals:'行为信号',Gaps:'问题方向',Evidence:'原文证据',Workspace:'工作区',
  'FOR SOFTWARE BUILDERS':'为软件构建者而设计','Product discovery':'产品研究','Local workspace · V1':'本地工作区 · V1','WORKSPACE':'工作区',
  'LOCAL · V1':'本地 · V1','COMPETITIVE PAIN INTELLIGENCE':'竞争产品痛点研究',
  'AI scheduling':'AI 自动排期','Daily planning':'每日规划','Task management':'任务管理',
  'Pain · 不满':'不满','Switching · 迁移':'迁移','Workaround · 替代办法':'替代办法','Money · 付费表达':'付费表达',
  'Evidence strength':'证据直接性','Classification confidence':'分类把握','Direct · 原文明确表达':'原文明确表达','Indirect · 需要推断':'需要推断',
  'BUILD HYPOTHESIS ·':'开发假设 ·','pain':'不满','switching':'迁移','workaround':'替代办法','money':'付费表达','sample':'虚构样本','manual':'手动录入','connector':'来源接入',
  Bilibili:'哔哩哔哩',Zhihu:'知乎',Xiaohongshu:'小红书','Hacker News':'Hacker News','Stack Exchange':'Stack Exchange',Other:'其他',
  'YOUR COMPETITIVE ADVANTAGE STARTS HERE':'从真实用户问题，建立竞争优势','RESEARCH COVERAGE':'证据覆盖','LOCAL PIPELINE':'本地数据流程','A DECISION BRIEF, BUILT AROUND YOU':'围绕你的目标，决定下一步',
  'Competitors → Signals → Gaps → Evidence':'竞争产品 → 行为信号 → 问题方向 → 原文证据',
};
const chineseToEnglish: Record<string,string> = {
 '针对 Motion 的自动排期样本，先验证「固定时间块不可移动」与一键重新排期，保留用户最后确认权。':'For the Motion scheduling scenario, validate locked time blocks and one-step rescheduling with final user approval.',
 '最近一次自动排期怎样违背你的实际工作时间？你最后手动改了哪些任务？':'How did the last automatic schedule conflict with your working hours? Which tasks did you change manually?',
 '针对 Sunsama 的套餐样本，先验证只包含个人每日规划的轻量方案，测试独立价格与真实试用付费。':'For the Sunsama pricing scenario, validate a focused personal daily-planning plan and test actual trial payments.',
 '你每日真正使用哪些规划功能？能否为只保留这些功能的原型支付一次试用费用？':'Which planning features do you actually use each day? Would you pay for a trial of a prototype containing only those features?',
 '针对 Todoist 的脚本与历史样本，先验证可核对的任务历史归档与导出，替代用户维护的表格。':'For the Todoist workaround scenario, validate auditable task-history archiving and export to replace user-maintained spreadsheets.',
 '请展示你的任务备份脚本或表格。迁移时最怕丢失哪些完成记录？':'Show your task backup script or spreadsheet. Which completed records are you most afraid of losing during migration?',
 '针对 Notion 的关系迁移样本，先验证保留页面链接与附件的迁移清单，让用户核对迁移前后差异。':'For the Notion migration scenario, validate a checklist that preserves page links and attachments and makes before/after differences auditable.',
 '上次导出丢失了哪些页面关系？你如何判断所有链接和附件已经迁移完整？':'Which page relationships were lost in your last export? How do you verify that every link and attachment migrated correctly?',
 '条待导入原文':'original records to import','分析期间工作区已改变；结果未应用，请重新生成。':'The workspace changed during analysis. Results were not applied; generate again.',
 '查看':'View','条作者未知':'unknown authors','样本':'samples','个来源':'sources',
 '用户不满':'Pain','离开 / 迁移':'Switching','替代办法':'Workaround','付费表达':'Willingness to pay','查看信号 ↗':'View signals ↗',
 'Pain · 不满':'Pain','Switching · 迁移':'Switching','Workaround · 替代办法':'Workaround','Money · 付费表达':'Willingness to pay',
 'Direct · 原文明确表达':'Direct · explicitly stated','Indirect · 需要推断':'Indirect · inferred',
 '核心页面':'Main pages','竞争研究视图':'Research views','个竞争产品':'competitors','待复核 ·':'unreviewed ·',
 '研究概览':'Research overview','先核对证据覆盖，再决定哪些问题值得验证。':'Check source coverage before choosing a problem to validate.','原文 · 已突出相关表述':'Original text · relevant wording highlighted',
 '从竞争产品开始':'Start with your competitors','定义你要研究的产品，再把用户反馈连接到下一步开发决策。':'Define your competitors, then connect user feedback to your next build decision.',
 '用户的行为，比热度更有用':'Understand what users actually do','追踪不满、迁移、替代办法与付费表达，保留每一条原始证据。':'Track pain, switching, workarounds and willingness to pay, with the original evidence attached.',
 '把重复痛点，变成待验证的方向':'Turn recurring pain into hypotheses','从有证据的问题出发。这里的开发假设需要访谈验证，不能直接证明需求成立。':'Start with documented problems. Every build hypothesis still needs user validation.',
 '每个判断，都能回到原文':'Trace every finding to its evidence','核对来源、时间与分类，让证据和你的判断保持可追溯。':'Check the original source, date and classification behind each finding.',
 '+ 添加竞争产品':'+ Add competitor','+ 录入真实证据':'+ Add evidence','+ 新建 Gap':'+ New gap',
 '演示模式 · 样本不代表市场事实':'Demo records are not market evidence','内置反馈为虚构示例，链接仅指向产品官网。真实证据单独筛选；持续追踪尚未接入自动采集。':'Built-in feedback is fictional and links to product websites only. Filter real records separately. Scheduled collection is not connected.',
 '关闭提示':'Dismiss notice','添加竞争产品':'Add competitor','新建待验证方向':'Create a build hypothesis','录入一条真实证据':'Add original evidence','取消':'Cancel',
 '产品名称':'Product name','产品网址':'Product website','产品类别':'Category','例如 Task management':'e.g. Task management','保存竞争产品':'Save competitor',
 '方向标题':'Gap title','受影响的人':'Affected audience','具体问题':'Specific problem','值得验证的开发假设':'Build hypothesis to validate','访谈验证问题':'Interview question',
 '新建方向是研究假设；到 Evidence 关联原文后才会显示证据统计。':'A new gap is a hypothesis. Link original records in Evidence before it appears in aggregate findings.','保存 Gap':'Save gap',
 '竞争产品':'Competitor','来源':'Source','信号分类':'Signal classification','原文发布时间（含时区）':'Published timestamp (with timezone)',
 '原文链接':'Original source URL','https://…/原帖':'https://…/original-post','来源记录 ID（带 repo / 产品范围）':'Source record ID (include repository / product scope)',
 '来源内作者 ID（可选）':'Source author ID (optional)','用于同一来源内去重作者':'Used to deduplicate authors within the same source','关联 Gap':'Linked gap','待归类':'Unclustered',
 '证据直接性':'Evidence directness','分类 confidence（人工标注 0–1）':'Classification confidence (manual, 0–1)','完整原文':'Full original text',
 '请保留作者原意。Money signal 表示付费表达，不代表已付费；confidence 表示分类把握，不是需求成立的概率。':'Preserve the author’s meaning. Money signals express willingness to pay, not completed payments. Confidence describes the classification, not market demand.',
 '保存并查看证据':'Save and view evidence','证据筛选':'Evidence filters','筛选竞争产品':'Filter competitor','全部产品':'All competitors','信号类型':'Signal type','筛选信号类型':'Filter signal type','全部类型':'All signal types',
 '筛选来源':'Filter source','全部来源':'All sources','时间':'Time range','筛选时间':'Filter time range','全部时间':'All time','最近 30 天':'Last 30 days','最近 90 天':'Last 90 days',
 '数据性质':'Record origin','筛选数据性质':'Filter record origin','虚构样本':'Fictional samples','真实手动录入':'Manually imported records','真实来源接入':'Collected source records','全部（含样本）':'All (including samples)',
 '关键词':'Keyword','搜索证据原文':'Search original text','搜索原文…':'Search original text…','筛选 Gap':'Filter gap','全部方向':'All gaps','重置筛选':'Reset filters','有证据的问题方向':'Evidence-linked hypotheses','原始信号':'Original signals',
 '虚构示例 · 不用于市场结论':'Fictional samples · not market findings','混合数据 · 含虚构样本':'Mixed records · includes fictional samples','真实证据 · 请核对原文':'Source records · verify the original text',
 '含虚构样本':'Includes fictional samples','基于录入证据':'Based on imported evidence','证据':'Evidence records','来源内作者':'Source-specific authors',
 '下一次访谈，先问这个':'Ask this in your next interview','来源内作者不能视为跨平台独立用户。':'Authors counted within sources are not cross-platform unique users.','样本统计不代表真实需求规模。':'Sample counts do not measure real demand.',
 '明确表达':'Explicit statement','推断分类':'Inferred classification','核对证据 ↗':'Check evidence ↗','证据详情':'Evidence details','关闭证据详情':'Close evidence details','来源 / 记录 ID':'Source / record ID','作者 ID':'Author ID','未知':'Unknown','发布时间':'Published at','录入时间':'Imported at',
 '分类状态 / 依据':'Review status / reasoning','待人工复核':'Pending manual review','人工标注 / 示例':'Manually tagged / sample','人工录入或演示标注；请对照原文核对。':'Manual or sample label. Verify it against the original text.',
 '这是虚构演示原文。':'This excerpt is fictional.','没有对应真实帖子。下方仅为产品官网，不是原始证据链接。':'There is no corresponding real post. The link below is the product website, not original evidence.',
 '查看产品官网 ↗':'Visit product website ↗','打开原始证据 ↗':'Open original source ↗','调整信号分类':'Change classification','确认分类已复核':'Confirm classification reviewed','调整关联 Gap':'Change linked gap',
 '先选一条证据':'Select a record','查看完整原文、来源链接与分类依据。':'Inspect the original text, source URL and classification reasoning.','证据尚未关联 Gap':'These records are not linked to a gap yet','当前条件下没有证据':'No evidence matches these filters','调整筛选，或录入真实反馈并关联 Gap。空结果不会生成结论。':'Change the filters, or add source feedback and link a gap. Empty results produce no finding.','录入证据':'Add evidence',
 '本地工作区':'Local workspace','无自动采集 · 数据保存在此浏览器':'No scheduled collection · saved in this browser','导出工作区 ↗':'Export workspace ↗','导出 JSON':'Export JSON','导入 JSON':'Import JSON','导入工作区 JSON（替换当前数据）':'Import workspace JSON (replace current data)','导入会替换当前工作区，请先导出备份。':'Import replaces the workspace. Export a backup first.','重置演示数据':'Reset demo','先验证问题，再决定开发什么。':'Validate the problem before deciding what to build.',
 '看清用户为什么离开。':'Understand why users leave.','找到值得你解决的问题。':'Find a problem worth solving.','原文、行为与竞争差异，放在同一张研究桌上。':'Original feedback, user behavior and competitive gaps in one research workspace.',
 '请提供原文的 HTTPS 来源链接。':'Provide the HTTPS URL of the original.',
 '请粘贴 1–20000 字的原文。':'Paste 1–20000 characters of original feedback.',
 '原文日期无效，或在未来。':'Publication date is invalid or in the future.',
 '已识别平台，但尚未接入链接评论采集。请在当前报告粘贴原文，或导入平台 JSON；没有向其他平台搜索。':'Platform detected; URL comment collection is not connected. Paste originals in this report or import platform JSON. No other platform was searched.',
 '发布日期未知':'Publication date unknown',
 '笔记与知识管理':'Notes and knowledge management',
 '条真实记录':'source records','收起导入与模型':'Close import & models','多平台导入 / 国内模型':'Import sources / local providers','竞品研究':'Competitor research','下一步开发建议':'Next build recommendations','原文优先 · 待复核记录不用于开发建议':'Originals first · unreviewed records do not support build advice',
 '导入真实原文，选择分析模型':'Import source feedback and choose a model','竞争产品归属':'Assign to competitor','导入竞争产品':'Import target competitor','来源平台':'Source platform','导入平台':'Import source platform','公开来源链接':'Public source URL','来源链接':'Source URL','处理中…':'Processing…','获取原文并预览':'Fetch and preview originals',
 '原生平台 JSON 或统一 records JSON':'Native platform JSON or normalized records JSON','平台 JSON':'Platform JSON','解析 JSON 并预览':'Parse and preview JSON','确认归属并导入':'Confirm attribution and import','请确认这些内容属于所选竞品；抓取成功不代表相关性成立。分类先标为待复核。':'Confirm that this feedback concerns the selected competitor. Successful collection does not establish relevance. Classifications remain unreviewed.',
 '国内模型服务':'China-based model providers','只发送真实原文与开发目标；密钥保留在本机服务端。切换模型不会获得额外平台访问权限。':'Only source feedback and your build goals are sent. Keys stay on the local server. Switching models does not grant platform access.',
 '模型供应商':'Model provider','国内模型':'China-based provider','千问 · 阿里云北京':'Qwen · Alibaba Cloud Beijing','DeepSeek · 官方 API':'DeepSeek · official API','未配置服务端 Key / API Host · 未完成真实模型调用':'Server key / API host not configured · live model call not tested','发送真实证据并生成建议':'Send source evidence and generate advice',
 '当前记录反映的竞争切入点':'Competitive angle supported by these records','原文已导入，等待分类与关联':'Records imported; classification and clustering pending','证据尚不足，先补齐原文':'Insufficient evidence; collect originals first','不会为没有证据的品牌生成通用建议。':'No generic advice is generated for a competitor with no evidence.',
 '演示研究':'Sample research','真实记录':'Source records','样本原文':'Sample excerpts','真实原文':'Source originals','待复核':'Unreviewed','关联问题':'Linked gaps','用户具体说了什么':'What users actually said','虚构原文':'Fictional excerpt','查看原文':'View original','没有记录。先添加来源，不自动编造评价。':'No records. Add a source before drawing conclusions.','这个品牌旁边，你可以验证什么':'What to validate alongside this competitor','无时间覆盖':'No date coverage','无来源':'No sources','产品官网 ↗':'Product website ↗','暂停追踪':'Pause tracking','恢复追踪':'Resume tracking',
 '你的下一步开发建议':'Your next build recommendations','结合开发目标排列研究方向。产品假设与 AI 建议依据已捕获原文生成，并保留来源引用。':'Product hypotheses and AI advice use captured originals and retain source citations.',
 '结合开发目标排列研究方向。当前规则建议依据人工关联的 Gap 与证据，模型建议另行标明。':'Prioritize research around your build goals. Rule-based advice uses manually linked gaps and evidence; model advice is labeled separately.',
 '你服务的用户':'Your target users','目标用户':'Target audience','优先开发方向':'Preferred build direction','开发方向':'Build direction','先按证据覆盖排列':'Prioritize evidence coverage','开发约束':'Build constraints','独立开发者与自由职业者':'Independent developers and freelancers','单人 · 两周内验证原型':'Solo builder · validate a prototype within two weeks',
 '还不能给出有依据的开发建议':'Not enough reviewed evidence for build advice','先导入原文，复核分类，并在 Evidence 关联 Gap。':'Import originals, review classifications and link them to a gap in Evidence.',
 '演示建议 · 需真实验证':'Demo recommendation · needs real validation','规则建议 · 基于已分类记录':'Rule-based advice · classified records','匹配你的优先方向':'Matches your preferred direction','为什么先看这个':'Why investigate this first','适合你的最小验证':'Smallest validation step for you','下一次用户访谈':'Your next user interview','现在还缺什么':'What is still missing',
 '按你的优先方向、直接证据数与迁移 / 替代行为排列，不是市场规模或成功概率评分。改变开发目标会重新排列；样本永远只用于演示。':'Ordered by your preferred direction, direct evidence and switching / workaround behavior. This is not a market-size or success-probability score. Change your goals to reorder. Samples remain demo-only.',
 '模型建议':'Model recommendations',' · 输入已改变，需重新生成':' · Inputs changed; generate again','千问':'Qwen',
 '公开接口':'Public API','公开评论 Feed':'Public review feed','需要 API Key':'API key required','JSON / 手动导入':'JSON / manual import','统一 JSON / 手动导入':'Normalized JSON / manual import',
 '仓库 Issues 或单个 Issue 评论；分页首批最多 30 条，排除 PR。':'Repository issues or comments on one issue. First page: up to 30 records; pull requests excluded.',
 '指定帖子的一层评论，最多 20 条；不代表全站搜索。':'Up to 20 direct comments on one thread; not a site-wide search.',
 '指定 App 与国家区；原文回链可能为评论列表，不保证单条永久链接。':'One app and storefront. Links may lead to a review list rather than a permanent individual review.',
 '服务端 YOUTUBE_API_KEY；最多 50 条顶层评论。':'Server-side YOUTUBE_API_KEY required; up to 50 top-level comments.',
 '登录、OAuth 与访问限制随环境不同；当前无自动采集。':'Login, OAuth and access restrictions vary. Automated collection is not connected.',
 '支持提供的评论响应；未接入或绕过平台风控。':'Import a supplied comment response. Platform access controls are not bypassed.',
 '需要提供原文记录；没有可靠的自动采集接入。':'Provide original records; automated collection is not connected.',
 '需要提供原文记录；不绕过登录或验证码。':'Provide original records. Login and CAPTCHA controls are not bypassed.',
 '支持官方 items 响应；本次未实现在线收集器。':'Imports official items responses; no online collector implemented.',
 '在线收集需要本机服务；不代表所有平台均已自动接入。':'Online collection needs the local server; not every platform has a collector.',
 '当前未连接本机 API；JSON 导入可用，模型与 URL 收集需要 npm run dev。':'Local API not connected. JSON import is available; model calls and URL collection need npm run dev.',
 '已解析，检查原文后再导入。':'Parsed successfully. Check originals before importing.',
 '你提供的 JSON；真实性与采集范围需要核对。':'User-provided JSON. Verify authenticity and collection coverage.',
 '已取得原文，预览并确认竞争产品归属后再导入。':'Original records fetched. Preview and confirm competitor attribution before importing.',
 '请选择有效的竞争产品。':'Select a valid competitor.','当前分析需要 1–30 条真实证据；样本不会发送给模型。':'Analysis needs 1–30 source records. Demo samples are never sent.',
 '模型建议已生成；引用已校验，分类仍需人工复核。':'Model advice generated. References validated; classifications still need review.',
 '请填写有效的 HTTPS 产品网址。':'Enter a valid HTTPS product URL.','该竞争产品已在工作区中。':'This competitor is already in the workspace.',
 '原文链接必须为有效的 HTTPS 地址。':'Original sources require a valid HTTPS URL.','证据时间必须有效，且不能在未来。':'Use a valid published timestamp that is not in the future.',
 '这个来源记录已经录入，请避免重复。':'This source record has already been imported.',
 '工作区已导入并替换当前数据。':'Workspace imported and current data replaced.',
 'Gap 已保存；关联证据后会出现在方向列表中。':'Gap saved. Link evidence before it appears among findings.',
 '导入文件不能超过 5 MB。':'Import files must be under 5 MB.',
 '本地工作区无法读取，已显示演示数据；原存储暂未覆盖。可导入备份恢复，或重置演示。':'Saved workspace could not be read. Showing samples without overwriting stored data. Import a backup or reset the demo.',
 '当前修改仅保留在本次会话；浏览器无法保存，请导出备份。':'Changes are session-only because browser storage failed. Export a backup.',
 '重置将删除当前本地修改。请先导出备份。继续重置演示？':'Reset will replace local changes. Export a backup first. Reset the demo?',
 '工作区格式无效：需要 schema_version、competitors、gaps、signals。':'Invalid workspace: schema_version, competitors, gaps and signals are required.',
 '竞争产品字段无效。':'Invalid competitor fields.','Gap 字段无效。':'Invalid gap fields.','开发目标格式无效。':'Invalid builder profile.',
 'Signal 字段无效：请检查竞争产品、证据链接、时间、gap 和 confidence (0–1)。':'Invalid signal: check competitor, source URL, timestamp, gap and confidence (0–1).',
 '保存失败。':'Save failed.','录入失败。':'Could not add evidence.','导入失败。':'Import failed.','JSON 格式错误。':'Invalid JSON.','收集失败。':'Collection failed.','分析失败。':'Analysis failed.','请求失败。':'Request failed.',
 '需要有效 YouTube video ID。':'A valid YouTube video ID is required.','YouTube 评论获取需要服务端 YOUTUBE_API_KEY；可先导入官方 API JSON。':'YouTube comments require a server-side YOUTUBE_API_KEY. You can import official API JSON instead.',
 '请填写完整来源 URL。':'Enter a complete source URL.','需要公开 HTTPS 来源 URL。':'Use a public HTTPS source URL.','GitHub URL 必须来自 github.com。':'GitHub URLs must use github.com.',
 '请粘贴仓库、Issues 列表或单个 Issue URL。':'Paste a repository, issues list or individual issue URL.','GitHub 响应格式无效。':'Invalid GitHub response.',
 '请粘贴 Hacker News item URL。':'Paste a Hacker News item URL.','帖子不存在。':'Thread not found.','请粘贴 apps.apple.com 产品 URL。':'Paste an apps.apple.com product URL.','App Store URL 需要国家区与 App ID。':'App Store URLs require a storefront and app ID.','请粘贴 YouTube 视频 URL。':'Paste a YouTube video URL.',
 '千问尚未配置服务端 Key 与北京地域 API Host。':'Qwen needs a server-side key and Beijing API host.','DeepSeek 尚未配置服务端 API Key。':'DeepSeek needs a server-side API key.',
 '记录缺少有效发布时间；不能用采集时间冒充。':'A valid published timestamp is required; collection time cannot replace it.',
 '没有可导入的原文记录；不会把空响应当作成功。':'No original records were found. An empty response is not a successful import.',
 '单次导入最多 500 条记录。':'Import up to 500 records at once.','记录缺少有效来源链接。':'A record has no valid source URL.','记录缺少 ID、原文或 HTTPS 链接。':'A record is missing its ID, original text or HTTPS URL (or its text exceeds the limit).','Bilibili 导出需要 bvid，才能关联正确视频。':'Bilibili exports need bvid to identify the correct video.',
 '原文包含付费意向表达；仍需人工核对条件与语境。':'The text includes willingness to pay; conditions and context need review.',
 '检测到离开或更换工具表述，尚未人工复核。':'Possible switching behavior; not manually reviewed.',
 '检测到人工步骤或替代工具，尚未人工复核。':'Possible manual workaround or alternative tool; not manually reviewed.',
 '待分类反馈，暂放入 pain 候选；不代表原文已证明痛点。':'Unclassified feedback, provisionally tagged as pain; not evidence of a confirmed pain point.',
 '让计划适应不规则工作日':'Planning around irregular workdays','离开产品时，保留完整数据':'Preserve data when switching tools','只为真正用到的规划功能付费':'Pay only for planning features you use',
 '轮班或临时变化后，用户需要逐项挪动任务，自动安排难以表达实际限制。':'After shift changes or interruptions, users move tasks one by one because automatic scheduling misses real constraints.',
 '自由职业者、轮班工作者':'Freelancers and shift workers',
 '先验证可锁定时间块、按当日可用时间重新排期的轻量工具。':'Validate a lightweight rescheduler that locks fixed blocks and respects available hours.',
 '请展示上一次计划被打乱后，你怎样重新安排任务。哪些步骤最耗时？':'Show how you rebuilt your schedule after the last interruption. Which steps took the most time?',
 '迁移时丢失任务关系、附件或历史记录，使用户依赖手动导出和重复整理。':'Lost relationships, attachments or history force users to export and rebuild data manually.',
 '正在迁移任务与知识库的个人及小团队':'Individuals and small teams migrating tasks or knowledge bases',
 '验证保留关系与历史的可核对迁移工具，先支持一个明确的迁移路径。':'Validate a verifiable migration tool that preserves relationships and history, starting with one migration path.',
 '最近一次迁移丢了什么？你为修复它花了多少时间或费用？':'What was lost in your last migration? How much time or money did recovery take?',
 '个人用户需要少量规划功能，但套餐价格和功能组合无法匹配其使用方式。':'Individuals need a small set of planning features, but subscription bundles do not match their workflow.',
 '个人开发者、预算有限的自由职业者':'Independent developers and budget-conscious freelancers',
 '验证只解决每日规划的轻量付费方案，先做人工服务或可点击原型。':'Validate a focused paid daily-planning tool with a manual service or clickable prototype first.',
 '哪些功能你每天用？若只保留这些，你是否会实际付费试用？':'Which features do you use daily? Would you pay to try a tool that only provides those?',
};
export function translate(value: string, language: Language): string {
  const leading = value.match(/^\s*/)?.[0] || ''; const trailing = value.match(/\s*$/)?.[0] || ''; const trimmed = value.trim();
  if (!trimmed) return value;
  if(language==='en'&&!/[\u4e00-\u9fff]/.test(trimmed))return value;
  if(language==='en' && trimmed==='真实证据')return 'Source evidence';
  if(language==='zh'){const studio=studioChinese[trimmed]||studioDynamicChinese(trimmed);if(studio)return leading+studio+trailing;}
  const table = language === 'en' ? chineseToEnglish : englishToChinese;
  if (table[trimmed]) return leading + table[trimmed] + trailing;
  if (language === 'zh') return value.replace(/Evidence/g, '原文证据').replace(/Gap(?=。|。空|$|[， ])/g, '需求缺口').replace(/例如 Task management/g, '例如：任务管理');
  if (trimmed === '例如 Task management') return 'e.g. Task management';
  if (trimmed === 'https://…/原帖') return 'https://…/original-post';
  if (trimmed.startsWith('{"records"')) return '{"records":[{"id":"original-id","text":"Full feedback","url":"https://source.example/post","timestamp":"2026-10-09T00:00:00Z","author_id":"source-author-id"}]}';
  const reportCopy:Record<string,string>={'真实证据':'Source evidence','竞争产品研究':'Competitive product research','添加产品与反馈来源，在同一份报告查看数据、原文与开发建议。':'Add a product and feedback source. Review data, originals and build recommendations in one report.','生成研究报告':'Generate research report','反馈来源链接（可选）':'Feedback source URL (optional)','高级工具与跨竞品建议':'Advanced tools and cross-product recommendations','未找到官网域名一致的仓库；未将同名项目归属给该产品。':'No repository matched the product website. Same-name projects were not attributed to this product.'};
  if(reportCopy[trimmed])return reportCopy[trimmed];
  let out = trimmed;
  const patterns: [RegExp, (...matches: string[]) => string][] = [
    [/^查看 (\d+) 条证据 ↗$/, (_,n)=>`View ${n} evidence records ↗`],
    [/^(\d+) 待复核 · (\d+) 个竞争产品$/,(_,n,c)=>`${n} unreviewed · ${c} competitors`],
    [/^(\d+) 条待导入原文$/,(_,n)=>`${n} original records to import`],
    [/^新增 (\d+) 条，去重 (\d+) 条；分类仍待复核，尚未生成 Gap 结论。$/,(_,n,d)=>`Added ${n}, skipped ${d} duplicates. Review classifications before generating gap findings.`],
    [/^(.+) 目前仅支持原文 JSON 或手动导入，不支持 URL 自动采集。$/,(_,s)=>`${s}: JSON or manual import only. URL collection is not connected.`],
    [/^(.+) 需要统一 records JSON 或手动录入；没有自动抓取能力。$/,(_,s)=>`${s}: provide normalized records JSON or enter originals manually. No collector is connected.`],
    [/^(.+) 返回 HTTP (\d+)，本次没有导入。$/,(_,s,n)=>`${s} returned HTTP ${n}. No records were imported.`],
    [/^(.+) ID 缺失或重复。$/,(_,s)=>`${s} IDs are missing or duplicated.`],
    [/^模型服务返回 HTTP (\d+)；请检查地域、额度和模型权限。$/,(_,n)=>`Model service returned HTTP ${n}. Check region, quota and model access.`],
    [/^已配置 · (.+)$/,(_,m)=>`Configured · ${m}`],
  ];
  for (const [pattern, format] of patterns) if (pattern.test(out)) return out.replace(pattern, (...args) => format(...args.slice(0,-2)));
  // Dynamic product summaries and deterministic recommendation sentences have explicit grammar.
  for (const [zh,en] of Object.entries(chineseToEnglish).sort((a,b)=>b[0].length-a[0].length)) out = out.split(zh).join(en);
  const fragments: Record<string,string> = {
    '条已分类记录':'classified records','条虚构样本':'fictional samples','条样本':'samples','条证据':'records','条迁移':'switching signals','条付费表达':'willingness-to-pay signals','条替代办法':'workaround signals',
    '条迁移表达':'switching statements','条明确表达':'explicit statements','条作者未知':'unknown authors','个来源':'sources','关联此问题':'linked to this gap','已分类记录':'classified records',
    '与你选择的开发方向一致。':'Matches your selected build direction.','这是备选问题，尚未验证与你的目标用户匹配。':'An alternative hypothesis; target-audience fit is not validated.',
    '需要用真实原文替换演示样本；':'Replace fictional samples with real originals. ',
    '尚缺目标用户访谈、痛点发生频率与实际付费验证。':'Missing target-user interviews, recurrence data and actual payment validation.',
    '，先用访谈和可点击原型核对这个流程。开发约束：':'; validate this workflow with interviews and a clickable prototype. Build constraints: ',
    '面向':'For ','尚未填写':'Not specified','中，':': ','候选':'candidate','先问：':'Ask: ','人工标注':'manual annotation','演示标注':'sample annotation','录入标注':'imported annotation',
    '非需求成功概率':'not a demand-success probability',' · 用户已核对原文分类':' · Classification reviewed against original text',
    '该仓库最近更新首批最多 30 条 Issues（排除 PR 后可能更少）':'First page: up to 30 recently updated repository issues (fewer after excluding PRs)',
    '该 Issue 原文及首批最多 30 条评论':'Issue body and first page: up to 30 comments','该 Issue 首批最多 30 条评论':'First page: up to 30 comments on this issue','；跳过 ': '; skipped ',' 条空白或超长原文，未截断或修改原文':' empty or oversized originals; original text was not truncated',
    '指定帖子最多 20 条第一层评论，未覆盖嵌套回复':'Up to 20 direct comments; nested replies not collected',
    ' 区最新一页评论，原文链接可能指向评论列表':' storefront: latest page; source links may lead to a review list',
    '最多 50 条顶层评论；未采集回复':'Up to 50 top-level comments; replies not collected',
    ' 个竞争产品':' competitors',' 待复核':' unreviewed','虚构示例':'fictional sample','真实证据':'source evidence','条':' records ',
  };
  for (const [zh,en] of Object.entries(fragments).sort((a,b)=>b[0].length-a[0].length)) out=out.split(zh).join(en);
  return leading+out+trailing;
}
function localizeTree(node: ReactNode, language: Language): ReactNode {
  if (typeof node === 'string') return translate(node, language);
  if (Array.isArray(node)) return Children.toArray(node).map(child => localizeTree(child,language));
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<Record<string,any>>;
  if (element.props['data-original']) return element;
  // Each composite component localizes its own output; source text is explicitly preserved.
  if (typeof element.type !== 'string' && element.type !== Fragment) return element;
  const props: Record<string,unknown> = {};
  for (const key of ['placeholder','title','aria-label']) if (typeof element.props[key] === 'string') props[key] = translate(element.props[key],language);
  return cloneElement(element, props, localizeTree(element.props.children,language));
}
export function useLocale() { const context=useContext(Context); return { ...context, t: (value:string)=>translate(value,context.language), localize:(node:ReactNode)=>localizeTree(node,context.language) }; }
export function LanguagePicker() { const {language,setLanguage}=useLocale();return <label className="language-picker"><span>{language==='zh'?'界面语言':'Language'}</span><select aria-label={language==='zh'?'界面语言':'Interface language'} value={language} onChange={e=>setLanguage(e.target.value as Language)}><option value="zh">简体中文</option><option value="en">English</option></select></label>; }

Object.assign(chineseToEnglish,{'服务端 YOUTUBE_API_KEY；分页读取主评论和回复；单批最多 500 条，覆盖不足会明确标注。':'Server YOUTUBE_API_KEY; paginated comments and replies, up to 500 per batch. Partial coverage is labeled.'});
