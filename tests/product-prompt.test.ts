import {it,expect,vi} from 'vitest';
import {analyzeWithLocalClaude} from '../backend/intelligence/claude-local';
import {createPastedRecord,recordsToSignals} from '@gaplens/adapters';
it('product analysis requests a product MVP and preserves original IDs instead of requesting a video script',async()=>{
 const signals=recordsToSignals('YouTube',[createPastedRecord('I manually export data to a spreadsheet.','https://www.youtube.com/watch?v=aaaaaaaaaaa')],'product-prompt','manual');
 const runner=vi.fn().mockResolvedValue(JSON.stringify({subtype:'success',is_error:false,structured_output:{recommendations:[{title:'Test an export checker',rationale:'A user maintains a manual export.',next_step:'Verify the export path and compare one small prototype.',evidence_ids:[signals[0]!.id]}]}}));
 const result=await analyzeWithLocalClaude(signals,{workflow:'product',audience:'Independent builders',constraints:'Two weeks'},{runner});
 expect(runner.mock.calls[0]?.[1]).toContain('MVP');expect(runner.mock.calls[0]?.[1]).toContain('provisional product hypothesis');expect(runner.mock.calls[0]?.[1]).not.toContain('next_step gives a concrete next-video title');expect(result.result.recommendations[0]?.evidence_ids).toEqual([signals[0]!.id]);
});
