import type { Workspace, EvidenceSignal } from '@gaplens/types';
/** Fictional excerpts. URLs are context pages, never claimed as original posts. */
export function createSampleWorkspace(): Workspace {
  const competitors = [
    { id: 'motion', name: 'Motion', website: 'https://www.usemotion.com', category: 'AI scheduling', tracking: true },
    { id: 'sunsama', name: 'Sunsama', website: 'https://www.sunsama.com', category: 'Daily planning', tracking: true },
    { id: 'todoist', name: 'Todoist', website: 'https://www.todoist.com', category: 'Task management', tracking: true },
    { id: 'notion', name: 'Notion', website: 'https://www.notion.so', category: 'Workspace', tracking: true },
  ];
  const gaps = [
    { id: 'flexible-schedule', title: '让计划适应不规则工作日', problem: '轮班或临时变化后，用户需要逐项挪动任务，自动安排难以表达实际限制。', audience: '自由职业者、轮班工作者', hypothesis: '先验证可锁定时间块、按当日可用时间重新排期的轻量工具。', validation_question: '请展示上一次计划被打乱后，你怎样重新安排任务。哪些步骤最耗时？' },
    { id: 'portable-data', title: '离开产品时，保留完整数据', problem: '迁移时丢失任务关系、附件或历史记录，使用户依赖手动导出和重复整理。', audience: '正在迁移任务与知识库的个人及小团队', hypothesis: '验证保留关系与历史的可核对迁移工具，先支持一个明确的迁移路径。', validation_question: '最近一次迁移丢了什么？你为修复它花了多少时间或费用？' },
    { id: 'lean-planning', title: '只为真正用到的规划功能付费', problem: '个人用户需要少量规划功能，但套餐价格和功能组合无法匹配其使用方式。', audience: '个人开发者、预算有限的自由职业者', hypothesis: '验证只解决每日规划的轻量付费方案，先做人工服务或可点击原型。', validation_question: '哪些功能你每天用？若只保留这些，你是否会实际付费试用？' },
  ];
  const rows: [string, EvidenceSignal['source'], EvidenceSignal['signal_type'], string, string][] = [
    ['motion', 'Reddit', 'pain', 'My shifts change every week. The planner keeps moving tasks into hours I cannot work.', 'flexible-schedule'],
    ['motion', 'Reddit', 'switching', 'I stopped using the auto scheduler and went back to manually blocking my calendar.', 'flexible-schedule'],
    ['sunsama', 'Reddit', 'workaround', 'I keep a second calendar for available hours, then drag each task across by hand.', 'flexible-schedule'],
    ['todoist', 'GitHub', 'workaround', 'I wrote a small script to move unfinished tasks after a shift change.', 'flexible-schedule'],
    ['motion', 'App Store', 'money', 'I would pay for reliable rescheduling if I could lock my shift blocks.', 'flexible-schedule'],
    ['sunsama', 'Reddit', 'pain', 'Unexpected client calls mean I have to rebuild the rest of my day manually.', 'flexible-schedule'],
    ['notion', 'Reddit', 'switching', 'I moved away, but had to recreate the links between my exported notes.', 'portable-data'],
    ['notion', 'GitHub', 'pain', 'The export loses relationships. I cannot check whether the migration is complete.', 'portable-data'],
    ['todoist', 'GitHub', 'workaround', 'I export tasks each month and keep a spreadsheet of completed work.', 'portable-data'],
    ['notion', 'Reddit', 'money', 'I would pay once for a migration that preserves attachments and linked pages.', 'portable-data'],
    ['todoist', 'Reddit', 'pain', 'My task history did not survive the move to another tool.', 'portable-data'],
    ['sunsama', 'App Store', 'pain', 'For my personal planning I only use a fraction of what this subscription includes.', 'lean-planning'],
    ['motion', 'Reddit', 'switching', 'I cancelled because I could not justify the recurring cost for my simple workflow.', 'lean-planning'],
    ['sunsama', 'Reddit', 'money', 'I would buy a smaller plan that just gives me a daily task calendar.', 'lean-planning'],
    ['todoist', 'Reddit', 'workaround', 'I use a free task list and a calendar together instead of an all-in-one subscription.', 'lean-planning'],
    ['motion', 'App Store', 'pain', 'I want a simpler planner without paying for team features I never use.', 'lean-planning'],
  ];
  const signals = rows.map(([competitor_id, source, signal_type, raw_evidence, gap_id], i): EvidenceSignal => ({
    id: `sample-${i + 1}`, competitor_id, source, signal_type, raw_evidence, gap_id,
    source_record_id: `fictional-${i + 1}`, author_id: `fictional-user-${i + 1}`,
    source_url: competitors.find(c => c.id === competitor_id)!.website,
    timestamp: new Date(Date.UTC(2026, 9, 8 - i * 3, 10)).toISOString(),
    captured_at: '2026-10-09T00:00:00.000Z', evidence_strength: 'direct', confidence: 0.85,
    provenance: 'sample',
  }));
  return { schema_version: 1, competitors, gaps, signals };
}
