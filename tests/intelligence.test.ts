import { expect, it } from 'vitest';
import { createSampleWorkspace, dedupeSignals, filterSignals, parseWorkspace, summarizeGap } from '@gaplens/core';
import { importWorkspace } from '../apps/extension/src/workspace-storage';
it('calculates evidence-backed gap counts, dedupes records and does not invent cross-platform users', () => {
  const workspace = createSampleWorkspace(); const first = workspace.signals[0]!;
  const signals = [...workspace.signals, { ...first, id: 'duplicate' }];
  const gap = summarizeGap(workspace.gaps[0]!, signals);
  expect(gap.evidence).toHaveLength(6); expect(gap.counts).toEqual({ pain: 2, switching: 1, workaround: 2, money: 1 });
  expect(gap.sources).toBe(3); expect(gap.competitors).toBe(3); expect(gap.sample).toBe(6);
  const sameAuthor = [{ ...first, author_id: 'person' }, { ...first, id: 'other', source_record_id: 'other', author_id: 'person' },
    { ...first, id: 'github', source: 'GitHub' as const, source_record_id: 'github', author_id: 'person' },
    { ...first, id: 'unknown', source_record_id: 'unknown', author_id: null }];
  const result = summarizeGap(workspace.gaps[0]!, sameAuthor);
  expect(result.identifiable_users).toBe(2); expect(result.unknown_authors).toBe(1);
});
it('filters types, source, text, provenance and publication window together', () => {
  const signals = createSampleWorkspace().signals;
  const now = new Date('2026-10-09T00:00:00Z');
  expect(filterSignals(signals, { competitor_id: 'motion', signal_type: 'pain', source: 'Reddit', query: 'SHIFTS', days: 30 }, now).map(s => s.id)).toEqual(['sample-1']);
  expect(filterSignals(signals, { provenance: 'manual' }, now)).toEqual([]);
  expect(filterSignals(signals, { days: 30 }, now)).toHaveLength(10);
  expect(filterSignals([{ ...signals[0]!, timestamp: '2026-12-01T00:00:00Z' }], { days: 90 }, now)).toEqual([]);
});
it('rejects unsafe links, invalid references, invalid classifications and duplicate IDs on import', () => {
  for (const update of [{ source_url: 'javascript:alert(1)' }, { source_url: 'https://user:pass@example.com' },
    { competitor_id: 'missing' }, { gap_id: 'missing' }, { confidence: 1.5 }, { timestamp: 'invalid' },
    { author_id: 42 }, { signal_type: 'trend' }, { provenance: 'unknown' }, { raw_evidence: ' ' }]) {
    const workspace = createSampleWorkspace(); Object.assign(workspace.signals[0]!, update);
    expect(() => parseWorkspace(workspace)).toThrow();
  }
  const workspace = createSampleWorkspace(); workspace.signals.push(workspace.signals[0]!);
  expect(() => importWorkspace(JSON.stringify(workspace))).toThrow();
  expect(() => importWorkspace('{}')).toThrow();
});
it('dedupes imported source records, while keeping real evidence separate from mock data', () => {
  const workspace = createSampleWorkspace();
  workspace.signals.push({ ...workspace.signals[0]!, id: 'dupe' });
  workspace.signals.push({ ...workspace.signals[0]!, id: 'real', provenance: 'manual' });
  expect(importWorkspace(JSON.stringify(workspace)).signals).toHaveLength(17);
  expect(dedupeSignals(workspace.signals).find(s => s.id === 'real')).toBeDefined();
});
it('removing a gap assignment immediately reduces the gap evidence without losing raw evidence', () => {
  const workspace = createSampleWorkspace();
  workspace.signals[0]!.gap_id = null;
  expect(summarizeGap(workspace.gaps[0]!, workspace.signals).evidence).toHaveLength(5);
  expect(filterSignals(workspace.signals, {})).toHaveLength(16);
});
