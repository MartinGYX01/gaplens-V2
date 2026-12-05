import {it,expect} from 'vitest';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {intelligenceMiddleware} from '../backend/intelligence/api';
async function request(method:string,url:string,body='',headers:Record<string,string>={},port=5173){
 const req={method,url,headers:{host:'127.0.0.1:5173',...headers},async *[Symbol.asyncIterator](){yield Buffer.from(body);}} as IncomingMessage;
 const result={status:0,body:{} as any};const res={statusCode:0,setHeader(){},end(this:{statusCode:number},text:string){result.status=this.statusCode;result.body=JSON.parse(text);}}as unknown as ServerResponse;
 await intelligenceMiddleware({DEEPSEEK_API_KEY:'secret-do-not-expose'},()=>port)(req,res,()=>{});return result;
}
it('capability responses disclose configuration state but never secrets',async()=>{const r=await request('GET','/api/capabilities');expect(r.status).toBe(200);expect(JSON.stringify(r.body)).not.toContain('secret-do-not-expose');expect(r.body.providers.find((p:any)=>p.id==='deepseek').configured).toBe(true);});
it.each<Record<string,string>>([{host:'evil.example'},{origin:'https://evil.example'}])('blocks cross-site or non-local requests before dispatch: %j',async headers=>{expect((await request('POST','/api/research','{}',{'content-type':'application/json',...headers})).status).toBe(403);});
it('bad input is rejected without a server crash or workspace mutation',async()=>{
 expect((await request('POST','/api/research','not-json',{'content-type':'application/json'})).status).toBe(400);
 expect((await request('POST','/api/research','{}',{'content-type':'text/plain'})).status).toBe(415);
 expect((await request('POST','/api/research','x'.repeat(1_000_001),{'content-type':'application/json'})).status).toBe(400);
 expect((await request('POST','/api/missing','{}',{'content-type':'application/json'})).status).toBe(404);
});

it('serves APIs on the actual loopback port and rejects other origins', async () => {
 const headers={host:'127.0.0.1:5194',origin:'http://127.0.0.1:5194'};
 expect((await request('GET','/api/capabilities','',headers,5194)).status).toBe(200);
 expect((await request('GET','/api/capabilities','',{host:'localhost:5194',origin:'http://localhost:5194'},5194)).status).toBe(200);
 expect((await request('GET','/api/capabilities','',{...headers,origin:'http://127.0.0.1:5173'},5194)).status).toBe(403);
 expect((await request('GET','/api/capabilities','',{...headers,host:'evil.example:5194'},5194)).status).toBe(403);
});
