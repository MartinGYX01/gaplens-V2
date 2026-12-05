// @vitest-environment node
import { it, expect, vi, afterEach } from 'vitest';
import { PublicCollectionGate, type CollectionStorage } from '../deploy/public-collection';
import worker from '../deploy/worker';
class Storage implements CollectionStorage {
  data = new Map<string, unknown>(); private tail: Promise<unknown> = Promise.resolve();
  async get<T>(key: string) { return structuredClone(this.data.get(key)) as T | undefined; }
  async put<T>(key: string, value: T) { this.data.set(key, structuredClone(value)); }
  async delete(key: string) { return this.data.delete(key); }
  transaction<T>(fn: (tx: CollectionStorage) => Promise<T>): Promise<T> {
    const next=this.tail.then(()=>fn(this)); this.tail=next.catch(()=>undefined); return next;
  }
}
const origin='https://review.example';
function request(ip='192.0.2.1', id='aaaaaaaaaaa') { return new Request(origin+'/api/social/research',{method:'POST',headers:{'content-type':'application/json','CF-Connecting-IP':ip},body:JSON.stringify({url:'https://www.youtube.com/watch?v='+id})}); }
function upstream() {
 let calls=0;
 const fetcher=vi.fn(async (input:any)=>{
  if(String(input).startsWith('https://www.googleapis.com/')) { calls++; return Response.json({items:[{snippet:{videoId:'aaaaaaaaaaa',topLevelComment:{id:'comment-a',snippet:{textOriginal:'Please explain this step',videoId:'aaaaaaaaaaa'}}}}]}); }
  return Response.json({title:'Video',author_name:'Creator'});
 });
 vi.stubGlobal('fetch',fetcher); return {count:()=>calls};
}
const gate=(storage:Storage)=>new PublicCollectionGate({storage},{YOUTUBE_API_KEY:'fixture-test-key'});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
it('persists attempts across instances, caches official results, and rejects the fifth minute request before upstream',async()=>{
 const storage=new Storage(),up=upstream();
 for(let i=0;i<4;i++)expect((await gate(storage).fetch(request())).status).toBe(200);
 expect(up.count()).toBe(1);
 const blocked=await gate(storage).fetch(request());expect(blocked.status).toBe(429);expect(blocked.headers.get('retry-after')).toBeTruthy();expect(up.count()).toBe(1);
 expect(JSON.stringify([...storage.data.values()])).not.toContain('192.0.2.1');
 expect(JSON.stringify([...storage.data.values()])).not.toContain('fixture-test-key');
});
it('enforces per-network daily attempts after minute windows change',async()=>{
 let now=Date.UTC(2026,11,5,10);vi.spyOn(Date,'now').mockImplementation(()=>now);
 const storage=new Storage();upstream();
 for(let i=0;i<20;i++){now+=61000;expect((await gate(storage).fetch(request())).status).toBe(200);}
 now+=61000;expect((await gate(storage).fetch(request())).status).toBe(429);
 now=Date.UTC(2026,11,6,0);expect((await gate(storage).fetch(request())).status).toBe(200);
});
it('bounds site-wide attempts across different networks',async()=>{
 let now=Date.UTC(2026,11,5,10);vi.spyOn(Date,'now').mockImplementation(()=>now);
 const storage=new Storage();upstream();
 for(let i=0;i<200;i++) { now+=61000; expect((await gate(storage).fetch(request('198.51.100.'+i))).status).toBe(200); }
 now+=61000;expect((await gate(storage).fetch(request('203.0.113.1'))).status).toBe(429);
});
it('counts failed upstream attempts and releases concurrency slots',async()=>{
 const storage=new Storage();vi.stubGlobal('fetch',vi.fn(async()=>new Response('blocked',{status:403})));
 for(let i=0;i<4;i++)expect((await gate(storage).fetch(request())).status).toBe(200); // existing collector returns a retained empty study with notices
 expect((await gate(storage).fetch(request())).status).toBe(429);
});
it('holds persistent concurrency leases and coalesces same-video requests from different networks',async()=>{
 const storage=new Storage();let finish!:(r:Response)=>void;let count=0;
 vi.stubGlobal('fetch',vi.fn(async(input:any)=>{
  if(String(input).startsWith('https://www.googleapis.com/')){count++;return new Promise<Response>(resolve=>{finish=resolve;});}
  return Response.json({title:'Video',author_name:'Author'});
 }));
 const g=gate(storage);const first=g.fetch(request());
 await vi.waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect((await gate(storage).fetch(request())).status).toBe(429);
 const second=g.fetch(request('192.0.2.2'));await new Promise(resolve=>setTimeout(resolve,10));
 finish(Response.json({items:[]}));
 expect((await first).status).toBe(200);expect((await second).status).toBe(200);expect(count).toBe(1);
});
it('fails closed on storage errors, untrusted network id, cross-site or oversized requests',async()=>{
 const storage=new Storage(),up=upstream();vi.spyOn(storage,'transaction').mockRejectedValue(Error('offline'));
 expect((await gate(storage).fetch(request())).status).toBe(503);expect(up.count()).toBe(0);
 const noIp=request();noIp.headers.delete('CF-Connecting-IP');expect((await gate(new Storage()).fetch(noIp)).status).toBe(503);
 const foreign=request();foreign.headers.set('origin','https://other.example');expect((await gate(new Storage()).fetch(foreign)).status).toBe(403);
 const huge=request();huge.headers.set('content-length','1000001');expect((await gate(new Storage()).fetch(huge)).status).toBe(400);
});
it('routes Worker collection through the shared durable binding and preserves ordinary assets',async()=>{
 const storage=new Storage();upstream();const g=gate(storage);
 const binding={idFromName:vi.fn(()=> 'fixed'),get:vi.fn(()=>({fetch:(r:Request)=>g.fetch(r)}))};
 const env={ASSETS:{fetch:vi.fn(async()=>new Response('asset'))},YOUTUBE_API_KEY:'fixture-test-key',PUBLIC_COLLECTION_GATE:binding};
 expect((await worker.fetch(request(),env)).status).toBe(200);expect(binding.idFromName).toHaveBeenCalledWith('public-collection-v1');
 expect(await (await worker.fetch(new Request(origin+'/'),env)).text()).toBe('asset');
});
