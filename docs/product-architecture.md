# GapLens V1 产品与架构

2026-10-09 更新。定位：Competitive Pain Intelligence for software builders。

## 产品边界

服务既写代码又决定做什么的独立开发者、技术创始人与小团队。问题是“竞争产品用户为什么不满、迁移、使用替代办法、表达付费意向”，输出是带原文证据的开发假设与访谈方向。

只保留四个页面：Competitors、Signals、Gaps、Evidence。旧创作者方向、泛评论总结、热度趋势和通用机会评分不进入 V1。旧区域架构决策保存在 `history/`，不是本次交付的前置条件。保留未来语言与服务地域独立的原则；当前没有模型调用。

## 当前闭环

原 sidepanel HTML/React 同时作为 WXT 扩展与普通 Vite 网页入口。

```text
sample / manual / JSON import
  → validated Workspace
  → core dedupe + filter
  → Gap evidence counts + raw records
  → React four-page workspace
  → localStorage / JSON export
```

App 不依赖浏览器扩展 API，所以网页不需要当前视频。原 YouTube adapter / content script / hook 继续保留并测试，作为未来来源识别能力；不会把视频标题当作用户痛点。

Gap 文案是人工研究笔记/模板，统计是确定性计算。不存在 LLM 自动分类或自动聚类。Gap 关联可在 Evidence 调整，新建 Gap 在有匹配证据时才显示聚合结果。

## 下一阶段真实数据流

```text
competitor + approved source identifiers
  → backend collector (credentials, pagination, incremental cursor)
  → original source record (URL, author, timestamps, body)
  → dedupe and classification review
  → EvidenceSignal + Gap association
  → validated Workspace-compatible response
```

来源 adapter 与业务 core 分离；前端不能携带私密 API/模型密钥。未来采集应记录失败、last_success_at、coverage、source record edits/deletions，并分别保存发布时间与采集时间。Tracking 标记在后端接入前只表示研究对象配置。

GitHub 是工程闭环首选，前提是竞品存在有效公开仓库。当前日历产品样例的需求验证应优先真实 Reddit 帖子和访谈，不能用无关 GitHub 仓库补足数字。不要因 API 易接入而假定来源具有目标用户代表性。

## 后续验收

1. 原文/URL/时间可以在来源复核；来源失败必须报错，不用空数组伪装成功。
2. 记录与作者去重规则明确；跨平台用户未确认身份时不合并。
3. 分类 confidence 可复核；原文未表达的 switching/money 不得推断成直接证据。
4. 增量更新不能重复记录；来源变动与删除应更新或标记证据状态。
5. 真实与样本隔离；Gap 无证据时不显示结论。
6. 先验证研究输出是否改变开发决策，再接入自动化、账户与支付。
