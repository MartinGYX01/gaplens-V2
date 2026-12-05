# 后端预留目录

GapLens V1 当前使用经过验证的 Workspace + 浏览器本地存储，无需 Supabase、登录、数据库或 API Key 即可演示。TypeScript 契约位于 `packages/shared/types/src/index.ts`。

下一阶段先实现一个真实来源的服务端采集，再选择持久化方案。数据库至少承载 competitors、source records、signals、gaps 与 signal-gap 关联；保留 source_record_id、raw_evidence、source_url、published/captured timestamps、confidence 与 provenance。

不要把采集或模型私密凭据放入网页/扩展包。当前没有 migrations/functions，也没有已运行的持续追踪任务。
