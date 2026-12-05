import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {intelligenceMiddleware} from './intelligence/api.ts';
const types:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.zip':'application/zip','.txt':'text/plain; charset=utf-8'};
export function createLocalServer(assetDirectory:string,env:Record<string,string|undefined>=process.env){
 const root=resolve(assetDirectory);
 const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  try {await intelligence(req,res,()=>{void serve();});}catch{if(!res.headersSent){res.statusCode=500;res.end('The local service could not complete this request.');}}
  async function serve(){
   if(!['GET','HEAD'].includes(req.method||'')){res.statusCode=405;res.end('Method not allowed');return;}
   try{
    const pathname=decodeURIComponent(new URL(req.url||'/','http://127.0.0.1').pathname);
    const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!path.startsWith(root+sep)||pathname.split('/').some(p=>p.startsWith('.'))||!types[extname(path)]){res.statusCode=404;res.end('Not found');return;}
    const bytes=await readFile(path);res.setHeader('Content-Type',types[extname(path)]!);res.setHeader('Cache-Control',pathname.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache');res.setHeader('Content-Length',bytes.length);
    if(pathname.endsWith('.zip'))res.setHeader('Content-Disposition','attachment; filename="GapLens-Chrome.zip"');
    res.end(req.method==='HEAD'?undefined:bytes);
   }catch{res.statusCode=404;res.end('Not found');}
  }
 });
 const intelligence=intelligenceMiddleware(env,()=>{const address=server.address();return address&&typeof address==='object'?address.port:5173;});
 return server;
}
