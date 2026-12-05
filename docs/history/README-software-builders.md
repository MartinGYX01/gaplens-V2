# GapLens V1

**Competitive Pain Intelligence for software builders.**

帮助独立开发者、技术型创始人与小型软件团队，研究竞争产品用户的不满、迁移、workaround 和 money signals，以证据决定下一步开发什么。

本次直接重构原 `MartinGYX01/gaplens` 的 npm workspaces / React / WXT 工程。网页演示与 Chrome Side Panel 使用同一份界面与核心逻辑，没有另建产品或仓库。原 YouTube 元数据 adapter、内容脚本、浏览器桥接及回归测试保留。旧版 README 与未提交架构文档完整保存于 `docs/history/`。

## 启动

需要 Node.js 22.12+ 和 npm。首次安装运行 `npm ci`；已有依赖可直接启动：

```sh
npm run dev
```

打开 **http://127.0.0.1:5173/**，无需扩展、API Key、数据库或模型账号。固定端口被占用时先关闭旧的 GapLens 服务。

网页生产预览：

```sh
npm run build:demo
npm run preview
```

扩展开发与构建：

```sh
npm run dev:extension
npm run build:extension
npm run zip
```

开发扩展加载 `apps/extension/.output/chrome-mv3-dev`；生产扩展加载 `apps/extension/.output/chrome-mv3`。在 Chrome 的扩展页开启开发者模式，加载对应目录，再点击 GapLens 图标。V1 工作台不依赖当前标签页是否为 YouTube。保留的 YouTube 内容脚本只识别元数据，尚未采集评论。

```sh
npm run check
```

以上统一完成类型检查、测试、扩展生产构建与网页生产构建。`npm run dev:manual` 保留旧扩展开发别名。

## 一份报告完成主流程

填写产品后直接生成单份报告，数据、用户行为摘录、开发建议与完整原文集中呈现。主导航只有「研究报告」。Signals、Gaps、Evidence 保留为折叠的数据管理工具，不再要求用户来回跳转。

报告包含采集记录数、来源内作者数、去锚点的来源链接数、时间范围、支持与不同意见、最小交付与验证任务。可以直接在报告内打开完整原文，或导出包含全部原文和来源链接的 Markdown。GitHub 单个 Issue 的回复沿用已采集原帖主题，避免把价格讨论拆成没有证据的新故障。

四种行为匹配可重叠，引用回复、付款提问和否定表达不作为本人付费或迁移证据。分类与建议为规则初稿，不能推导市场规模、收入或当前问题发生率。刷新保留来源 URL，更新变更的 connector 原文并保留证据 ID 与关联；手动编辑内容不被覆盖。

没有通用 AI 总结、趋势榜、创作者选题或 Opportunity Score。原版本并未真正实现这些功能，因此本次替换的是旧“视频识别 → 观众选题”界面与路线图。

追踪/暂停当前是本地研究对象状态，不触发后台抓取；暂停不会删除已有证据。已实现按需在线采集与千问/DeepSeek 分类分析；没有定时持续任务、后端数据库或跨设备同步。模型结果和导入分类仍需人工复核，不直接生成已证实需求。网页的本机服务提供这些接口；Chrome 扩展保留本地 JSON/人工流程，尚未连接本机采集和模型服务。

## 演示与数据真实性

内置 4 个产品、16 条虚构反馈、3 个待验证方向。所有样本标为 `provenance: sample`。样本 URL 仅为产品官网，界面不把它显示成原帖。统计只反映这些记录，不代表真实用户数、市场规模或增长。

真实反馈可以通过“录入真实证据”加入，填入 HTTPS 原文链接、来源记录 ID、发布时间、原文与人工分类。默认展示虚构样本；新增真实证据后切换到手动录入筛选。真实数据与样本可分别筛选；选择“全部”时明确显示混合数据提示。

confidence 是分类把握（0–1），不是需求成立概率。Direct 表示原文明确表达，Indirect 表示需要推断。Money 表示付费意向表述，不代表已付款。Gap 的问题、受众、假设由样本模板或用户填写，聚合逻辑不会从数量推导这些叙述，更不自动证明假设。

一条来源记录在 V1 标一个主要信号类型；来源 + 来源记录 ID 去重（记录 ID 必须包含必要的仓库/产品范围）；样本与真实记录分开去重。同来源作者 ID 可用于作者计数，不能把跨平台 ID 直接合并成“独立用户”。作者未知单独显示。30/90 天按原文发布时间计算，不展示虚构增长率。

## 本地保存与导入导出

- 工作区使用浏览器 localStorage（key: `gaplens:competitive-pain:v1`）。刷新/关闭重开后恢复，网页与扩展是不同 origin，数据不自动同步。
- “导出工作区”保存 JSON；窄屏顶栏也可导出。“导入 JSON”替换工作区，操作前应导出备份。当前导入控件在桌面侧栏。
- 导入限制 5 MB，验证 schema、必需字段、ID 唯一性、关联完整性、HTTPS 链接和 confidence 范围。失败不修改当前工作区。
- 存储损坏时展示样本并提醒，首次加载不会覆盖损坏记录。保存失败会提示仅保存在本次会话，应导出备份。
- 重置演示会先确认再覆盖当前工作区。文件仅在本机处理，不上传到服务。

## 数据契约

`Workspace`: `schema_version`、`competitors`、`gaps`、`signals`。

`Competitor`: `id`、`name`、`website`、`category`、`tracking`、可选 `feedback_url`。

`EvidenceSignal`:

```text
id, competitor_id, source, source_record_id, author_id,
signal_type (pain | switching | workaround | money),
raw_evidence, source_url, timestamp, captured_at,
gap_id (nullable), evidence_strength (direct | indirect),
confidence (0–1), provenance (sample | manual | connector),
review_status (pending | reviewed), classification_reason
```

`Gap`: `id`、`title`、`problem`、`audience`、`hypothesis`、`validation_question`。证据量和分类数从关联的 signals 计算，不另外存储评分。

## 文件结构

```text
apps/extension/
  entrypoints/sidepanel/   # 共用 React 四页工作台与响应式样式
  src/workspace-storage.ts # 工作区读取、保存、JSON 导入
  vite.demo.config.ts      # 复用上述 HTML/React 入口的网页预览
  wxt.config.ts            # 保留 WXT 扩展，更新产品说明
  entrypoints/youtube.content.ts  # 保留元数据识别
  src/use-current-content.ts      # 保留浏览器识别桥接
packages/shared/types/src/index.ts # 新契约 + 原内容/评论类型
packages/core/src/intelligence.ts  # 校验、去重、筛选、Gap 聚合
packages/core/src/sample.ts        # 明确标记的虚构演示工作区
packages/adapters/                 # 保留原接口与 YouTube adapter
backend/supabase/                  # 仍是预留，不需要数据库即可演示
tests/                            # 原 adapter/hook 回归与 V1 数据流测试
docs/product-architecture.md       # V1 边界、接入顺序
docs/history/                      # 原 README / 架构文档快照
```

## 接下来接入什么

下一步建议完善 **GitHub Issues 与 issue comments** 的增量采集与分页；当前按需接入已实现。：为有公开仓库的竞争工具选择 2–3 个具体项目，获取稳定记录 ID、原文、作者、发布时间和 html_url。先做人工标注校验，再做增量更新与自动分类。GitHub Issues 接口也会返回 PR，需要排除带 `pull_request` 的记录。参考 [GitHub Issues 官方文档](https://docs.github.com/en/rest/issues/issues) 与 [Issue comments](https://docs.github.com/en/rest/issues/comments)。

对于当前 Motion/Sunsama 等闭源演示产品，GitHub 不一定有足够反馈覆盖。实际研究它们时优先手动录入可核对的 Reddit 迁移帖，随后接入获准的 Reddit 数据访问，以验证 switching/money 信号。按 [Reddit Data API Terms](https://redditinc.com/policies/data-api-terms) 确认访问方式后再做自动化采集。

YouTube 官方评论接入可复用现有 adapter，但优先级低于产品问题帖。App Store 评论在确定稳定且允许的获取方式后加入。每个来源必须显示采集覆盖与最后成功同步时间；未接入时不能声称持续追踪已经运行。

建议真实验证闭环：2–3 个竞品 → 50 条可核对反馈 → 人工复核四类分类 → 3 个有原文支撑的问题方向 → 找 10 位软件构建者测试是否会改变开发决策。

## 本次研究工作台升级

中英文切换覆盖四页、表单、导入工具、模型状态与规则建议，语言偏好单独保存。原始证据和用户填写内容保留原文，不伪装成翻译。设计参考 Linear Customer Requests 的上下文反馈与 Productboard 的原文证据流程：中性背景、细边框、明确标题层级、原文关键词高亮、独立建议视图。

### 在线来源与国内模型

复制 `.env.example` 为仓库根目录 `.env`，仅在本机填写密钥，重启 `npm run dev`。不要提交 `.env` 或把密钥填入前端。

- 千问：`DASHSCOPE_API_KEY` 加 `DASHSCOPE_WORKSPACE_ID`，或指定官方北京 `QWEN_BASE_URL`；默认 `qwen-plus`。
- DeepSeek：`DEEPSEEK_API_KEY`；默认 `deepseek-flash`。
- YouTube：`YOUTUBE_API_KEY`。

请求使用 JSON 输出并验证每条记录分类、原文引用子串、引用 ID 和置信度。模型不能引用不存在的证据；真实记录最多每批 30 条。模型建议基于本次输入，不证明产品需求。真实调用会向所选模型服务发送这些原文与开发目标，界面说明后由用户点击分析。

GitHub / App Store / Hacker News 提供限定 URL 的按需收集器；YouTube 收集器需要密钥。GitHub、Reddit、YouTube、App Store、Bilibili、Hacker News、Stack Exchange 提供对应原生 JSON 解析；知乎、小红书仅统一 records JSON 或人工录入。统一格式见导入工具示例。每批最大 500 条，保留原文/时间/作者/URL，导入后分类待复核。

在线测试原始结果见 `docs/platform-live-results.json`，可用 `node scripts/probe-platforms.mjs` 重新测试。结果只是本机网络的单次代表性端点验证，不是全网或中国大陆可访问承诺。

新增关键文件：`src/CompetitorResearch.tsx`、`src/i18n/index.tsx`、`packages/core/src/research.ts`、`packages/adapters/src/evidence-import.ts`、`backend/intelligence/{api,collectors,providers}.ts`、`scripts/probe-platforms.mjs`。

## 报告优先的新版流程

新增后直接打开产品报告；支持采集的来源开始研究，需手动输入的平台会在提交前说明，当前产品选择刷新后恢复。无需先人工分类或关联 Gap 才能看到候选主题与初步建议。新增 `src/ProductReport.tsx`、`packages/core/src/product-report.ts`、`backend/intelligence/discovery.ts`；官网域名匹配后才自动归属 GitHub 仓库；思源官网的精确域名与路径使用已验证的官方仓库映射。输入反馈来源可直接采集已支持平台。报告是规则分析；真实模型配置和调用另行说明，未实现任意产品全网自动研究。完整验收见 VERIFICATION.md（117 项测试）。


## 来源入口与手动原文

产品官网或反馈链接共用入口会识别平台，反馈来源链接优先。小红书、知乎、B 站、Reddit、Stack Exchange 的 URL 评论采集尚未接入：提交前显示说明与原文输入，没有原文不能新建空报告；已有空报告在原页面补充原文即可，不需重复创建。GitHub / App Store / Hacker News 按限定链接采集，YouTube 需要服务端密钥。识别平台不等于已经实现采集。

粘贴原帖或一条评论作为一条记录，最多 20000 字，不拆分假评论；支持追加、链接、作者及可选日期，分类待复核。未知作者为 null；未知发布日期为 timestamp 空字符串并带 timestamp_status=unknown，captured_at 仍是导入时间。未知日期不进入日期覆盖与近 30/90 天筛选。首次输入即生成规则分析初稿；结论仍需结合实际场景核对。

手动原文与已采集原文按平台、产品、原始链接、文本对照，保留查询/锚点里的讨论 ID，忽略分享令牌与换行差异；已知的不同作者/日期不合并。刷新/导入仅修复旧的未复核 pasted 记录重复，保留人工复核记录。原始文本不修改。新增源码包括 source-links.ts、FeedbackPasteFields.tsx，以及 source-entry.test.ts。


## 2026-10-10 评论上传入口

支持 UTF-8 TXT / CSV（5 MB、500 条、20000 字/条），提供空白模板、预览、重复记录合并、双语错误和采集失败回退。TXT 只在明确的 --- 分隔处拆条；缺失日期不使用采集时间。截图、PDF、XLSX 尚不支持。原项目完整检查：143 项测试通过，类型检查和网站/扩展构建通过。详见本聊天输出的评论上传验收文档。
