# GapLens V0.1

Chrome Extension + YouTube 的最小工程框架。当前可以通过扩展图标打开 Side Panel，识别当前视频的 URL、videoId、title 与 channel；支持切换标签页和 YouTube 页面内导航。

**当前没有评论采集、AI 分析、数据库、登录或支付。** 界面不会展示虚构评分和分析结果。

最新产品方向：插件与网页同步开发，一套代码支持国内与国际两套服务配置；中文版和英文版独立于服务地域配置。详见 [双入口与区域架构决策](docs/product-architecture.md)。下面的运行方式和目录描述仍对应已实现的插件框架，网页和模型服务尚未实现。

## 快速开始

需要 Node.js **22.12+**（推荐 Node.js 24 LTS）、npm 和 Chrome **116+**。在本 README 所在目录运行：

```sh
npm ci
npm run dev
```

WXT 会构建开发扩展并启动本地热更新服务器；终端保持运行。已明确关闭自动打开浏览器，手动加载到你的 Chrome。以下命令是同一开发模式的便捷别名：

```sh
npm run dev:manual
```

1. 打开 `chrome://extensions`，启用“开发者模式”。
2. 点击“加载已解压的扩展程序”，选择 `apps/extension/.output/chrome-mv3-dev`。
3. 固定 GapLens 扩展图标，打开 YouTube 视频播放页。
4. 点击 GapLens 图标，Side Panel 显示当前视频信息。
5. 安装或重载扩展后，刷新已经打开的 YouTube 页面，让内容脚本重新注入。

生产构建输出到 `apps/extension/.output/chrome-mv3`。交付或验证时运行：

```sh
npm run build
```

**开发与生产输出分开**：开发时加载 `chrome-mv3-dev`，交付时加载 `chrome-mv3`。切换模式时在 Chrome 中移除旧模式的扩展并加载对应目录，避免两个副本同时工作。生产构建无需开发服务器。

## 命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | WXT Chrome 开发模式与热更新 |
| `npm run dev:manual` | 启动开发服务器，手动加载扩展 |
| `npm run prepare` | 生成 WXT 类型与配置（安装依赖时自动执行） |
| `npm run typecheck` | 检查共享模块、测试、扩展的 TypeScript 类型 |
| `npm test` | URL、DOM 识别、消息及侧栏状态的回归测试 |
| `npm run build` | 生成 Chrome Manifest V3 扩展 |
| `npm run check` | 类型检查 + 测试 + 生产构建 |
| `npm run zip` | 生成扩展 ZIP，方便分享给开发伙伴 |

根目录采用 npm workspaces；`package-lock.json` 固定依赖。共享包直接导出 TypeScript 源码，由 WXT/Vite 在扩展构建时编译，无需额外打包流程。私有 workspace 使用 `*` 引用本地包，不向 npm 发布。

## 目录与职责

```text
gaplens/
├── apps/extension/
│   ├── entrypoints/
│   │   ├── background.ts           # 扩展图标打开 Side Panel
│   │   ├── youtube.content.ts      # 页面读取、SPA/延迟元数据更新、消息响应
│   │   └── sidepanel/              # React 界面、样式、HTML 入口
│   ├── src/use-current-content.ts  # 标签页事件、异步请求、状态与清理
│   ├── wxt.config.ts              # WXT、React、Manifest/权限
│   └── tsconfig.json
├── packages/
│   ├── core/src/index.ts          # 平台选择、内容识别编排、变化检测
│   ├── adapters/src/
│   │   ├── platform-adapter.ts    # PlatformAdapter、PageContext、未实现错误
│   │   └── youtube/               # URL 解析、DOM 提取、评论接口骨架
│   └── shared/types/src/index.ts  # ContentItem、CommentItem、消息契约
├── backend/supabase/README.md     # 预留位置，尚未接入 Supabase
├── tests/                        # 真实边界与行为测试
├── vitest.config.ts
├── tsconfig.base.json
└── package.json
```

依赖方向：`extension → core/adapters/types`，`core → adapters/types`，`adapters → types`。core 和 adapters 不依赖 Chrome API；Chrome API 集中在扩展入口和界面桥接中。

识别数据流：

```text
Side Panel 查询当前标签页
  → tabs.sendMessage(GET_CONTENT)
  → youtube.content.ts
  → core.identifyContent(PageContext, adapters)
  → YouTubeAdapter.readContent()
  → ContentItem → Side Panel
```

内容脚本监听 WXT locationchange 和 YouTube navigate-finish，并每秒检查一次当前页面元数据，以补偿导航后延迟更新。只在内容实际变化时发通知；`capturedAt` 不参与变化比较。侧栏只接受当前标签页的通知，并丢弃过时异步请求。后台只配置打开侧栏的行为，不储存内容。

## 数据模型与适配接口

- `ContentItem`：platform、id（YouTube videoId）、标准化 URL、可为空的 title/channel、capturedAt、ready/partial 状态。
- `CommentItem`：platform、评论 id、所属 contentId、正文、作者、发布时间、点赞数、可选 parentId/sourceUrl。
- `PlatformAdapter`：`supports(url)`、`readContent(PageContext)`、`fetchComments(content, query)`。
- `CommentQuery` / `CommentPage` 预留分页 cursor、limit、取消信号。
- `fetchComments()` 当前明确抛出 `AdapterNotImplementedError`，不会用空列表伪装成功。

评论缺失时间用 null；频道缺失用 null。未来接入数据时保留证据来源与原始评论 id。

## 支持范围与权限

主验收路径是桌面版 `https://www.youtube.com/watch?v=...`。URL 解析还支持 youtu.be、m.youtube.com、shorts/live/embed 并统一为 watch 链接。首页、搜索页、无效 videoId、其他网站返回不支持。

标题和频道从当前视频 DOM 提取，只有 videoId 匹配的 DOM/元数据才允许使用，防止页面内切换时混入旧视频。Shorts 的 DOM 选择器、移动版、直播与 embed 的完整元数据仅提供尽力支持；信息不完整会标为 partial。YouTube 可能调整页面结构，需要用真实页面维护选择器。没有注入页面时，界面提供刷新页面的提示。

生产权限仅为 `sidePanel`，主机权限仅限 `https://*.youtube.com/*` 与 `https://youtu.be/*`，内容脚本只注入 YouTube HTTPS 页面。主机权限用于读取这些标签页的 URL 和页面信息；没有添加全站 tabs、storage、scripting 权限。WXT 开发模式会自动增加调试所需权限，生产构建不携带这些调试权限。

未设置外部 API，也不需要 `.env`。本阶段不发送页面内容到外部服务。不要把未来的私密 API Key 放进扩展包。

## 本地手动验收

1. 打开普通 YouTube 视频：URL、videoId、标题、频道应与页面一致。
2. 点击另一个推荐视频：侧栏自动切换，旧标题不能绑定到新 videoId；可能先显示 partial 再更新。
3. 切换两个视频标签页：侧栏跟随当前标签页。
4. 返回 YouTube 首页或切换其他网站：显示“打开 YouTube 视频”，清除旧内容。
5. 关闭侧栏再打开：重新读取当前视频；扩展重载后刷新页面即可恢复。
6. 缓慢加载或缺失元数据：显示 partial，不编造标题和频道。
7. 在生产构建上重复以上路径，确认离开开发服务器后仍可使用。

自动化 DOM 测试与侧栏状态测试不等于真实 Chrome/YouTube 验收。见 `VERIFICATION.md` 记录本次验证范围。

## V0.1 Roadmap

- [x] npm workspaces、Git 仓库、WXT + React + TypeScript。
- [x] Chrome Side Panel、状态提示、重新识别。
- [x] YouTube URL/videoId/title/channel 识别及 SPA 更新。
- [x] PlatformAdapter、YouTube adapter、统一内容/评论类型。
- [x] Supabase 目录预留、类型检查、回归测试、构建命令。
- [ ] 优先用真实 Chrome 页面验收并记录 DOM 变更样本。
- [ ] 同步新增网页入口、共享界面文案和中英文切换；插件与网页共用输入/结果类型及分析流程。
- [ ] 预留国内/国际后端配置及模型适配层；每个区域先验证一家供应商，不将密钥放进前端。
- [ ] **下一项开发：YouTube 官方评论获取，含分页与错误状态。** 先确定凭据与调用边界，再实现 adapter 的评论接口；处理评论关闭、额度不足、取消请求、去重和排序。阶段目标：用户手动获取 100–500 条评论，并能核对来源。
- [ ] 评论证据列表：正文、作者、来源链接、数量与覆盖范围。
- [ ] 在评论输入可信后，再单独设计可替换 LLMProvider、问题/痛点/需求提取和证据关联。

这一阶段不开发其他平台、账号、支付、数据库或机会评分。加入团队时先从真实页面验收、评论 adapter 或界面证据列表中选一项独立任务。

## 参考文档

实现前通过 Context7 核对了 [WXT 入口约定](https://wxt.dev/guide/essentials/entrypoints)、[WXT 内容脚本与 SPA](https://wxt.dev/guide/essentials/content-scripts)、[WXT React 模块](https://github.com/wxt-dev/wxt/tree/main/packages/module-react)、[Chrome Side Panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)、[React createRoot](https://react.dev/reference/react-dom/client/createRoot) 与 [Vitest 配置](https://vitest.dev/config/)。
