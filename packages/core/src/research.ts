import type { Workspace, Competitor } from '@gaplens/types';
import { dedupeSignals, summarizeGap } from './intelligence';
export function competitorResearch(workspace: Workspace, competitor: Competitor) {
  const all = dedupeSignals(workspace.signals).filter(s => s.competitor_id === competitor.id);
  const real = all.filter(s => s.provenance !== 'sample');
  const records = real.length ? real : all;
  const reviewed = records.filter(s => s.review_status !== 'pending');
  const gaps = workspace.gaps.map(g => summarizeGap(g, reviewed)).filter(g => g.evidence.length).sort((a,b) => b.evidence.length - a.evidence.length || b.counts.money - a.counts.money || b.counts.switching - a.counts.switching);
  return { competitor, records, reviewed, pending: records.length - reviewed.length, sample: records.length > 0 && !real.length,
    sources: [...new Set(records.map(s => s.source))], oldest: records.map(s => s.timestamp).filter(Boolean).sort()[0], newest: records.map(s => s.timestamp).filter(Boolean).sort().at(-1),
    angle: !real.length ? ({
      motion: { action: '针对 Motion 的自动排期样本，先验证「固定时间块不可移动」与一键重新排期，保留用户最后确认权。', question: '最近一次自动排期怎样违背你的实际工作时间？你最后手动改了哪些任务？' },
      sunsama: { action: '针对 Sunsama 的套餐样本，先验证只包含个人每日规划的轻量方案，测试独立价格与真实试用付费。', question: '你每日真正使用哪些规划功能？能否为只保留这些功能的原型支付一次试用费用？' },
      todoist: { action: '针对 Todoist 的脚本与历史样本，先验证可核对的任务历史归档与导出，替代用户维护的表格。', question: '请展示你的任务备份脚本或表格。迁移时最怕丢失哪些完成记录？' },
      notion: { action: '针对 Notion 的关系迁移样本，先验证保留页面链接与附件的迁移清单，让用户核对迁移前后差异。', question: '上次导出丢失了哪些页面关系？你如何判断所有链接和附件已经迁移完整？' },
    } as Record<string,{action:string;question:string}>)[competitor.id] : undefined,
    gaps, gap_share: gaps.length ? Math.round(gaps[0]!.evidence.length / reviewed.length * 100) : 0,
    excerpts: [...records].sort((a,b) => Number(a.review_status === 'pending') - Number(b.review_status === 'pending') || Number(['switching','money'].includes(b.signal_type)) - Number(['switching','money'].includes(a.signal_type))).slice(0,3),
  };
}
export function buildRecommendations(workspace: Workspace) {
  const real = dedupeSignals(workspace.signals).filter(s => s.provenance !== 'sample' && s.review_status !== 'pending');
  const sample = !workspace.signals.some(s => s.provenance !== 'sample');
  const records = sample ? dedupeSignals(workspace.signals).filter(s => s.provenance === 'sample') : real;
  const focus = workspace.builder_profile?.focus;
  return workspace.gaps.map(g => summarizeGap(g, records)).filter(g => g.evidence.length).sort((a,b) =>
    Number(b.id === focus) - Number(a.id === focus) || b.direct - a.direct || (b.counts.switching + b.counts.workaround) - (a.counts.switching + a.counts.workaround))
    .slice(0,3).map((g, index) => ({ ...g, sample, priority: index + 1, matches_focus: g.id === focus,
      competitor_names: [...new Set(g.evidence.map(s => workspace.competitors.find(c => c.id === s.competitor_id)?.name || s.competitor_id))],
      evidence_ids: g.evidence.map(s => s.id),
      reasoning: `${g.evidence.length} 条${sample ? '虚构样本' : '已分类记录'}中，${g.counts.switching} 条迁移表达、${g.counts.workaround} 条替代办法、${g.counts.money} 条付费表达。${g.id === focus ? '与你选择的开发方向一致。' : '这是备选问题，尚未验证与你的目标用户匹配。'}`,
      next_step: `面向${workspace.builder_profile?.audience || g.audience}，先用访谈和可点击原型核对这个流程。开发约束：${workspace.builder_profile?.constraints || '尚未填写'}。`,
      missing: `${g.sample ? '需要用真实原文替换演示样本；' : ''}尚缺目标用户访谈、痛点发生频率与实际付费验证。`,
    }));
}
