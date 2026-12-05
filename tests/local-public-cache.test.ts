// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {intelligenceMiddleware} from '../backend/intelligence/api';
import {collectPublicYouTube} from '../backend/intelligence/youtube-public';
vi.mock('../backend/intelligence/youtube-public',()=>({collectPublicYouTube:vi.fn()}));
const id='Xrxy_W78SKk',url='https://www.youtube.com/watch?v='+id;
const study=()=>({mode:'live' as const,post:{platform:'YouTube' as const,url,title:'iPhone Duo is Messier Than You Think',creator:'Creator',description:''},records:[{id:id+':actual',text:'Please show the battery test.',url:url+'&lc=actual',author_id:null,timestamp:'',timestamp_status:'unknown' as const}],access:'collected' as const,metadata_status:'collected' as const,coverage:'1 public comment',notices:[],fetched_at:new Date().toISOString()});
async function request(middleware:ReturnType<typeof intelligenceMiddleware>,video=url){
 const req={method:'POST',url:'/api/social/research',headers:{host:'127.0.0.1:5194','content-type':'application/json'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify({url:video}));}} as IncomingMessage;
 let result:any;const res={setHeader(){},end(text:string){result=JSON.parse(text);}} as unknown as ServerResponse;
 await middleware(req,res,()=>{});return result;
}
it('retains a successful capture across local server restarts and never substitutes another video',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'gaplens-public-cache-'));
 try{
  const env={GAPLENS_PUBLIC_COMMENT_STORE:join(dir,'public.json')};
  vi.mocked(collectPublicYouTube).mockReset().mockResolvedValueOnce(study()).mockResolvedValue({...study(),records:[],access:'unavailable',notices:['YouTube did not return a readable public watch page.']});
  expect((await request(intelligenceMiddleware(env,()=>5194))).records).toHaveLength(1);
  const restored=await request(intelligenceMiddleware(env,()=>5194));
  expect(restored.records[0].text).toBe('Please show the battery test.');expect(restored.mode).toBe('snapshot');expect(restored.coverage).toContain(restored.fetched_at);
  const other=await request(intelligenceMiddleware(env,()=>5194),'https://www.youtube.com/watch?v=e9WGaciZgsc');
  expect(other.records).toHaveLength(0);
 }finally{await rm(dir,{recursive:true,force:true});}
});
