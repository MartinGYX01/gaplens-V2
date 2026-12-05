import { expect,it } from 'vitest';
import { decodeClaudeAnalysis } from '../backend/intelligence/claude-local';
it('turns an expired OAuth response into an actionable reconnect message without exposing upstream output',()=>{
 const raw=JSON.stringify({is_error:true,result:'Failed to authenticate: OAuth session expired and could not be refreshed',subtype:'error_during_execution'});
 expect(()=>decodeClaudeAnalysis(raw,[])).toThrow(/sign in again/i);
});
