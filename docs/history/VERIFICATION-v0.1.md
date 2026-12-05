# V0.1 验证记录

验证日期：2026-10-07（Asia/Kuala_Lumpur）。

## 已通过

- 环境：Node.js 24.19.0；WXT 0.21.4；React 19.3.0；TypeScript 5.9.3；Vite 8.3.3。
- `npm install`：成功，生成 `package-lock.json`；安装报告无已知依赖漏洞。
- `npm run check`：共享模块与扩展类型检查通过；2 个测试文件、26 项测试全部通过；Chrome Manifest V3 生产构建成功。
- 回归覆盖：watch/短链/移动链接/shorts/live/embed URL；拒绝无效链接与伪造域名；当前标题/频道；防止 SPA 旧元数据串用；缺失与回退元数据；当前 Shorts；未实现评论接口；变化检测；消息验证；标签页切换清空；缺失内容脚本恢复；异步旧结果丢弃；侧栏关闭时移除监听器。
- `npm run dev`：本机 `http://localhost:3000` 启动成功，开发扩展输出到 `apps/extension/.output/chrome-mv3-dev`。
- 开发入口 `/entrypoints/sidepanel/main.tsx` 和热更新客户端 `/@vite/client` 均返回 HTTP 200。Side Panel 是扩展页面，开发服务器的 `/sidepanel.html` 不是网页预览入口。
- `npm run zip`：成功生成生产扩展 ZIP。
- 生产 manifest 已检查：`side_panel.default_path = sidepanel.html`；仅 `sidePanel` 权限及 YouTube/短链主机权限；无 localhost 调试权限。
- 验证结束后已停止开发服务器，重新运行 `npm run dev` 即可启动。

## 尚待手动验收

本次没有在真实 Chrome 中加载扩展并操作在线 YouTube 页面。自动化 DOM 夹具及模拟浏览器事件不替代真实平台验收。请按 README 的 7 项验收步骤检查 Side Panel 入口、页面内切换、跨标签页、频道选择器与生产模式。

Shorts、移动版、直播和 embed 元数据支持有限；桌面 watch 页面为主验收路径。页面结构变化时应更新 adapter 的选择器与对应样本。当前没有任何 AI、数据库、账户、支付或评论网络请求。
