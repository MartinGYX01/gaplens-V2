// @vitest-environment node
import {expect,it} from 'vitest';
import {createLocalServer} from '../backend/local-server';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
it('serves built assets and keeps the API usable on the actual assigned port without exposing the env file',async()=>{
 const root=await mkdtemp(join(tmpdir(),'gaplens-server-test-'));
 await writeFile(join(root,'index.html'),'<!doctype html><title>GapLens</title>');
 await writeFile(join(root,'.env'),'SECRET=do-not-expose');
 const server=createLocalServer(root,{GAPLENS_LOCAL_CLAUDE:'0'});
 try{
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const address=server.address();if(!address||typeof address==='string')throw Error('No port');const base=`http://127.0.0.1:${address.port}`;
 expect((await fetch(base)).status).toBe(200);
 const response=await fetch(base+'/api/capabilities');expect(response.status).toBe(200);expect((await response.json()).accounts.keys).toContain('openai');
 expect((await fetch(base+'/.env')).status).toBe(404);
 expect((await fetch(base+'/api/capabilities',{headers:{origin:'https://evil.example'}})).status).toBe(403);
 expect((await fetch(base,{method:'POST'})).status).toBe(405);
 }finally{await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));await rm(root,{recursive:true,force:true});}
});
