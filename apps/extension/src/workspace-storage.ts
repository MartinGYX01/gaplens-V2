import { createSampleWorkspace, parseWorkspace, dedupeSignals, mergePastedFeedback } from '@gaplens/core';
import type { Workspace } from '@gaplens/types';
export const STORAGE_KEY = 'gaplens:competitive-pain:v1';
/** Old pending paste duplicates may predate canonical permalink/newline checks. */
function normalizeWorkspace(workspace:Workspace):Workspace {
  const isPaste=(s:Workspace['signals'][number])=>s.provenance==='manual'&&s.review_status==='pending'&&s.source_record_id.startsWith('pasted:');
  const merged=mergePastedFeedback(workspace.signals.filter(s=>!isPaste(s)),workspace.signals.filter(isPaste));
  const keep=new Set(merged.map(s=>s.id));
  return {...workspace,signals:dedupeSignals(workspace.signals.filter(s=>keep.has(s.id)))};
}
export function loadWorkspace(): { workspace: Workspace; warning: string } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return { workspace: saved ? normalizeWorkspace(parseWorkspace(JSON.parse(saved))) : createSampleWorkspace(), warning: '' };
  } catch {
    return { workspace: createSampleWorkspace(), warning: '本地工作区无法读取，已显示演示数据；原存储暂未覆盖。可导入备份恢复，或重置演示。' };
  }
}
export function saveWorkspace(workspace: Workspace): string {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace)); return ''; }
  catch { return '当前修改仅保留在本次会话；浏览器无法保存，请导出备份。'; }
}
export function importWorkspace(text: string): Workspace {
  if (text.length > 5_000_000) throw new Error('导入文件不能超过 5 MB。');
  const workspace = parseWorkspace(JSON.parse(text));
  return normalizeWorkspace(workspace);
}
