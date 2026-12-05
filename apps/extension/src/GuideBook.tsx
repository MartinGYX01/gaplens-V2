import { useLocale, LanguagePicker } from "./i18n";
export function GuideBook({
  onStart,
  onCompare,
  onDemo,
  onExtension,
}: {
  onStart: () => void;
  onCompare: () => void;
  onDemo: () => void;
  onExtension: () => void;
}) {
  const { language } = useLocale();
  const c = (zh: string, en: string) => (language === "zh" ? zh : en);
  const chapters = [
    {
      id: "guide-start",
      title: c("第一次使用：分析一支视频", "First study: review one video"),
      steps: [
        c(
          "点击顶部“分析新视频”，粘贴 YouTube 公开链接，再点“分析视频”。本机版会自动读取评论和可访问的回复，然后打开报告，无需 API key 或逐条复制。",
          "Choose “Analyze new video” in the header, paste a public YouTube link, then choose “Analyze video.” The local edition fetches comments and accessible replies automatically and opens the report. No API key or copying individual comments is needed.",
        ),
        c(
          "选择“提供评论”，打开原帖、展开评论，选中原文并复制。回到评论框粘贴后会自动生成报告，可识别每行一条、空行或 --- 分隔。在“导入设置”中取消“粘贴后自动生成报告”可先核对分隔方式。也可上传 UTF-8 TXT 或 CSV：表头为 comment,author,date,url，每行一条评论。作者、日期和每条评论链接可留空；空链接使用上方原帖网址。",
          "Choose “Bring comments” and open the original post, expand comments and copy the comment text. Paste it into the comments box to open a report automatically. Lines, blank lines and --- separators are recognized. Open Import settings and turn off “Generate a report when I paste” to review boundaries first. You can also upload UTF-8 TXT or CSV, with the header comment,author,date,url and one comment per row. Author, date and individual URL can be blank; a blank URL uses the original post link.",
        ),
        c(
          "核对文件预览，可选填写视频标题与研究目标，然后点击“分析这些评论”。报告会直接显示在同一页；加入新评论后会更新并去重。",
          "Review the file preview, optionally name the video and your research focus, then choose “Analyze these comments.” The report opens on the same page. Adding more comments updates the study and skips duplicates.",
        ),
      ],
      action: onStart,
      label: c("开始第一份研究 ↗", "Start your first study ↗"),
    },
    {
      id: "guide-read",
      title: c("阅读报告：从观众原话到下一支内容", "Read the report: from comments to your next video"),
      steps: [
        c(
          "先看完整样本概况。报告区分观众问题、内容需求、明确提到的视频体验问题及其他反馈；一条评论可能属于多个类别。已识别的创作者评论不计入观众信号。",
          "Start with the whole-sample brief. The report distinguishes viewer questions, content requests, explicit video issues and other feedback. Categories can overlap; identified creator comments are excluded from audience signals.",
        ),
        c(
          "点击任意信号数字，查看它所依据的评论。内容缺口会细分为资源文件、发布部署、手机适配、讲解节奏、音频、字幕等问题。每一项都保留支持原文。",
          "Click a signal count to inspect its supporting comments. Content gaps are grouped into resources, deployment, mobile layout, explanation pacing, audio, captions and related requests, with the original wording attached.",
        ),
        c(
          "在“评论证据”下展开“参考视频与延伸研究”，可查看参考链接及行业与竞品研究。公开研究可查询 Hacker News 与已匹配产品的 GitHub 问题；它们与视频评论分别计数，不代表全网覆盖。对竞品的差异点属于待验证假设，不能把“没找到”写成“竞品从未考虑过”。",
          "In Evidence, expand Reference videos & wider research for reference links and industry/competitor research. Public research queries Hacker News and mapped GitHub issues, separately from video-comment counts. Coverage is bounded; a missing search result is not proof a competitor never considered something.",
        ),
        c(
          "报告导航简化为概况、评论证据和行动建议。在行动建议中可生成或重新生成 AI 报告（仅本机演示设备）。第一项建议默认展开，点击其他标题可查看完整方案与原文引用；其他方案在“更多规划工具”中。先核对原视频是否已回答问题，再决定补充说明或制作后续视频。",
          "Use Overview, Evidence and Next steps to move through the report. In Next steps, generate or regenerate the AI report on the local demo device. The first recommendation is expanded; open another title for its full plan and citations. Additional plans are under More planning tools. Check whether the video already answers a request before making a clarification or follow-up.",
        ),
      ],
      action: onDemo,
      label: c("体验 60 条虚构评论的演示 ↗", "Explore the 60-comment illustrative demo ↗"),
    },
    {
      id: "guide-production",
      title: c("字幕核对与制作行动跟踪", "Transcript review and production tracking"),
      steps: [
        c(
          "在报告末尾打开“创作者设置”，填写目标观众、频道目标、可用制作时间与设备。制作草案会采用这些条件。",
          "In the final report chapter, open Creator settings and set your audience, goal, production time and equipment. Production drafts use these constraints.",
        ),
        c(
          "打开“添加或核对字幕”，一次性粘贴字幕或导入 SRT、VTT、TXT。公开字幕读取属于可选尝试，平台可能阻止访问。导入默认视为片段；只有核对过完整性才能勾选完整字幕。",
          "Open Add or review transcripts. Paste the transcript once or import SRT, VTT or TXT. Public caption lookup is optional and may be blocked by the platform. Imports default to excerpts; declare a full transcript only after checking completeness.",
        ),
        c(
          "关键词片段只是核对候选。可在每个主题下人工核对，也可在本地已登录设备上运行 AI 内容核对。每项结论保留评论及字幕片段；字幕片段不能证明视频遗漏某项内容。",
          "Keyword excerpts are candidates for review. Review a topic manually or run AI coverage review on the signed-in local device. Findings retain comment and transcript references; an excerpt cannot establish that a video omitted something.",
        ),
        c(
          "选择已保存的参考视频，可对照各自字幕覆盖。点击“跟踪这项行动”保存原始样本基线，发布后关联后续研究。比较的是各自样本中的请求，不代表建议造成了效果变化。工作区备份包含设置、字幕、核对及行动记录。",
          "Choose a saved reference study to compare transcript coverage. Track a next step to save the original sample baseline, then attach a follow-up study after publication. Changes between samples do not establish causal impact. Workspace backups include settings, transcripts, reviews and actions.",
        ),
      ],
    },
    {
      id: "guide-ai",
      title: c("选择 AI 模型", "Choose your AI model"),
      steps: [
        c(
          "证据报告不需要 AI。点击顶部“AI 模型”，可选择 GapLens AI 会员（RM9/月，DeepSeek V4 Flash，每月 100 份 AI 报告）、用自己的账户登录，或粘贴 API key。",
          "Evidence reports never need AI. Open “AI model” in the header to choose the GapLens AI plan (RM9/month, DeepSeek V4 Flash, 100 AI reports a month), sign in with your own account, or paste an API key.",
        ),
        c(
          "OpenRouter 登录后可用你自己的额度选择 Claude、Gemini、GPT 或 DeepSeek。“用 ChatGPT 登录”使用 Plus/Pro 套餐额度，OpenAI 目前只允许本机版使用。Claude 与 Gemini 会员订阅不允许第三方应用调用，请改用 OpenRouter 或各自控制台的 API key。",
          "OpenRouter sign-in lets you use Claude, Gemini, GPT or DeepSeek with your own credits. Sign in with ChatGPT uses a Plus/Pro allowance; OpenAI currently allows this only in the local edition. Claude and Gemini subscriptions can't be used by other apps, so use OpenRouter or an API key from their console.",
        ),
        c(
          "每个连接都会先用一组固定测试评论真实生成一次报告，并检查引用是否对应原文。未通过或之后出现密钥失效、额度不足、模型不可用时，该选项会自动停用并显示原因，可修正后重新测试。",
          "Every connection first produces a real report from a fixed test set, and its citations are checked against the comments. If it fails — now or later because of a rejected key, no credit or an unavailable model — the option switches off and shows why. Fix it and run the test again.",
        ),
        c(
          "API key 与登录令牌只保存在当前浏览器，不会写入工作区备份。分析时经由本网站服务器转发给服务商，服务器不保存；费用由你的账户承担。",
          "Keys and sign-in tokens stay in this browser and are not included in workspace backups. Each analysis passes them through this site's server to the provider without storing them; usage is billed to your account.",
        ),
      ],
    },
    {
      id: "guide-compare",
      title: c("寻找并对比两支视频", "Find and compare two videos"),
      steps: [
        c(
          "进入“对比两支视频”。视频 A 是你的起点；视频 B 可以来自已保存研究，或一个新链接。为每支视频提供各自的评论，避免混淆归属。",
          "Open “Compare two videos.” Video A is your starting point; video B can be a saved study or a new link. Give each source its own comments so attribution stays clear.",
        ),
        c(
          "“寻找相似视频”按标题和主题匹配已保存研究，不代表语义或画面相似度。没有匹配时可打开 YouTube 或全网视频搜索，再把结果链接粘贴到视频 B。当前不会自动获取这些搜索结果及其评论。",
          "“Find similar videos” matches title and topic terms in saved studies; it is not a semantic or visual similarity score. If there is no match, open YouTube or web-video search and paste a result into video B. Search results and their comments are not automatically collected.",
        ),
        c(
          "生成对比后，先看两边样本量与来源说明，再看共同需求和不同问题。数字是样本中的匹配评论数，不是质量排名。一个来源没有评论时，其问题应视为未知。",
          "After generating the report, check both sample sizes and coverage before comparing shared requests and different issues. Counts are matching comments, not a video-quality ranking. A source with no comments has unknown issues.",
        ),
      ],
      action: onCompare,
      label: c("打开视频对比 ↗", "Open video comparison ↗"),
    },
    {
      id: "guide-extension",
      title: c("Chrome 扩展：读取已加载评论", "Chrome extension: capture loaded comments"),
      steps: [
        c(
          "从网站“浏览器扩展”入口下载并解压。打开 chrome://extensions，启用开发者模式，选择“加载已解压的扩展程序”，再选中解压后的文件夹。该版本尚未上架应用商店。",
          "Download and unzip the package from “Extension.” Open chrome://extensions, turn on Developer mode, choose “Load unpacked” and select the extracted folder. This build is not listed in the Chrome Web Store.",
        ),
        c(
          "刷新 YouTube 普通播放页，打开 GapLens 侧栏，点击“加载并批量读取评论”。勾选自动加载后，页面会临时滚动读取可见样本，再恢复原位置。",
          "Refresh a regular YouTube watch page, open the GapLens side panel, then choose “Load & capture comments.” With loading enabled, it temporarily scrolls to load a visible sample and restores your position.",
        ),
        c(
          "核对前三条预览和实际条数，再点击“分析这个样本”。扩展只在你点击后读取可见评论。启用限量加载时单次最多 100 条，不代表完整讨论，也不会绕过权限。当前不支持 Shorts 评论采集。",
          "Check the preview and returned count before choosing “Analyze this sample.” Capture is user-triggered and limited to already loaded comments. Bounded loading captures up to 100 comments, not the full discussion, and does not bypass access. Shorts capture is not supported.",
        ),
      ],
      action: onExtension,
      label: c("查看安装与下载 ↗", "Installation and download ↗"),
    },
    {
      id: "guide-data",
      title: c("语言、文件限制与数据保存", "Languages, file limits and storage"),
      steps: [
        c(
          "右上角可切换 English / 简体中文，选择会被记住。界面和分析建议会切换语言；真实评论、作者、来源标题与链接保持原样。",
          "Switch English / 简体中文 in the header; your preference is remembered. Interface copy and rule-based suggestions change language. Actual comments, authors, source titles and URLs remain unchanged.",
        ),
        c(
          "文件上限 5 MB、500 条评论，每条最多 20000 字。TXT 未使用 --- 分隔时视为一条原文。截图、PDF 和 Excel 暂不支持。未知日期应留空，不能用读取时间代替发布日期。",
          "Files are limited to 5 MB, 500 comments and 20,000 characters per comment. A TXT file without --- separators is one original. Images, PDFs and Excel are not supported. Leave unknown dates blank; capture time is not a publication date.",
        ),
        c(
          "“我的研究”可按名称、平台和方向搜索。报告可导出，工作区可备份和恢复。数据保存在当前浏览器；扩展与网站存储独立，也没有账号同步。恢复备份会替换当前工作区，请先备份。",
          "“Your studies” supports search by name, platform and focus. Export reports and back up or restore the workspace. Data stays in this browser; extension and website storage are separate and there is no account sync. Restore replaces the current workspace, so back up first.",
        ),
      ],
    },
    {
      id: "guide-limits",
      title: c("结论边界与常见问题", "Limits and troubleshooting"),
      steps: [
        c(
          "能分析什么？评论明确提出的问题、内容请求和观众自己描述的视频体验。不能据此推断整条视频的留存、流失时间、点击率或缩略图表现，也没有自动观看视频或听取音轨。",
          "What can it analyze? Expressed questions, content requests and self-reported viewing issues. Comments cannot establish retention, drop-off times, click-through rate or thumbnail performance. GapLens does not automatically watch the video or analyze its audio track.",
        ),
        c(
          "为什么链接没有评论？本机版会尝试无需密钥的 YouTube 公开网页采集，单次最多 200 条、12 次请求。关闭评论、需登录和平台拦截时会显示原因；这不是完整评论区或稳定官方接口。配置官方 API key 后可改用最多 500 条的接口采集。Instagram、Facebook 等仍需获批权限或用户上传，不能据 YouTube 支持推断其他平台也能自动采集。",
          "Why did a link return no comments? The local edition tries experimental key-free YouTube public-web collection, up to 800 comments (Top and Newest orders, 500 kept) and 30 requests per run. Disabled comments, sign-in requirements and platform blocks are reported. This is not complete coverage or a stable official API. A configured official API key enables collection up to 500 records. Instagram, Facebook and other platforms still require approved access or uploads; YouTube support does not imply automatic access elsewhere.",
        ),
        c(
          "为什么某类是零？这只说明当前样本没有匹配表达，不代表视频没有问题。样本太小时，先增加评论和核对原文，不会自动补造证据。虚构演示的 60 条、40 条评论仅展示流程。",
          "Why is a category zero? It means no expression matched in this sample, not that the video has no issue. Add comments and inspect the originals when coverage is thin. Evidence is never invented to fill a gap; the 60- and 40-comment demos are synthetic workflow examples.",
        ),
        c(
          "为什么建议可能不准确？标准报告使用可解释的文本规则，可能漏掉讽刺、语境或复杂表达。本机已登录的 Claude Code 可使用会员额度，对最多 12 条观众评论生成真实 AI 建议。千问和 DeepSeek 仍需单独配置服务端密钥。模型建议需要核对原文。",
          "Why might a suggestion be wrong? The standard report uses explainable text rules, which can miss sarcasm, context and complex language. On this Mac, signed-in Claude Code can generate real AI advice from up to 12 audience comments using the subscription. Qwen and DeepSeek require separate server keys. Check model advice against the originals.",
        ),
      ],
    },
  ];
  return (
    <article className="g-guide">
      <div className="g-cover">
        <p className="s-kicker">{c("GapLens 使用手册", "GapLens user guide")}</p>
        <h2>
          {c("从一条评论，\n到下一支更有用的视频。", "From a viewer comment\nto a more useful next video.")}
        </h2>
        <p>
          {c(
            "写给教程与知识创作者的上手指南。先学会检查原文，再决定下一步。",
            "A practical guide for tutorial and educational creators. Inspect the words, understand the limits, then choose a next step.",
          )}
        </p>
        <div>
          <LanguagePicker />
          <button type="button" onClick={() => window.print()}>
            {c("打印 / 保存 PDF ↗", "Print / save PDF ↗")}
          </button>
          <a href="?guide=1">{c("打开可分享的指南链接 ↗", "Open the shareable guide link ↗")}</a>
        </div>
      </div>
      <nav aria-label={c("手册目录", "Guide contents")}>
        {chapters.map((chapter, i) => (
          <a key={chapter.id} href={"#" + chapter.id}>
            <span>{String(i + 1).padStart(2, "0")}</span>
            {chapter.title}
          </a>
        ))}
      </nav>
      {chapters.map((chapter, i) => (
        <section id={chapter.id} key={chapter.id}>
          <div className="g-chapter-heading">
            <span>{String(i + 1).padStart(2, "0")}</span>
            <h3>{chapter.title}</h3>
          </div>
          <ol>
            {chapter.steps.map((step, j) => (
              <li key={j}>{step}</li>
            ))}
          </ol>
          {chapter.action && (
            <button type="button" className="s-secondary" onClick={chapter.action}>
              {chapter.label}
            </button>
          )}
        </section>
      ))}
      <footer>
        {c(
          "使用手册 · 2026 年 10 月 19 日更新 · 功能以当前网站实际状态为准。",
          "User guide · Updated 19 October 2026 · Check the current site for actual availability.",
        )}
      </footer>
    </article>
  );
}
