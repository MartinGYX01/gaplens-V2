// Competition-only public evidence reader. No model, account, filesystem or arbitrary URL routes.
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {collectPublicYouTube} from '../backend/intelligence/youtube-public.ts';
import {publicYouTubeTranscript} from '../backend/intelligence/youtube-transcript.ts';
const tokenFile=new URL('../.env.comment-relay-token',import.meta.url);
if(!existsSync(tokenFile))writeFileSync(tokenFile,randomBytes(32).toString('hex'),{mode:0o600});
const secret=Buffer.from(readFileSync(tokenFile,'utf8').trim());
const instance=randomBytes(12).toString('hex');
let active=0,minute=0,calls=0;
const send=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-GapLens-Reader-Instance':instance});res.end(JSON.stringify(body));};
const server=createServer(async(req,res)=>{
 if(!['/v1/youtube/comments','/v1/youtube/transcript','/v1/health'].includes(req.url||'')){req.resume();return send(res,404,{error:'Not found.'});}
 const supplied=Buffer.from((req.headers.authorization||'').replace(/^Bearer /,''));
 if(supplied.length!==secret.length||!timingSafeEqual(supplied,secret)){req.resume();return send(res,401,{error:'Unauthorized.'});}
 if(req.url==='/v1/health'){req.resume();return send(res,200,{ready:true,service:'public-comments-only'});}
 if(req.method!=='POST'){req.resume();return send(res,405,{error:'POST required.'});}
 if(!req.headers['content-type']?.startsWith('application/json')){req.resume();return send(res,415,{error:'JSON required.'});}
 let bytes=0,raw='';
 try{for await(const part of req){bytes+=part.length;if(bytes>1024)return send(res,413,{error:'Request too large.'});raw+=part.toString();}
 const body=JSON.parse(raw);if(!body||Object.keys(body).length!==1||typeof body.video_id!=='string'||!/^[\w-]{11}$/.test(body.video_id))return send(res,400,{error:'A valid video_id is required.'});
 const window=Math.floor(Date.now()/60000);if(minute!==window){minute=window;calls=0;}if(active>=2||calls>=10)return send(res,429,{error:'Demo reader is busy. Try again shortly.'});calls++;active++;
 const abort=new AbortController();res.on('close',()=>{if(!res.writableEnded)abort.abort();});
 try{if(req.url==='/v1/youtube/transcript'){const t=await publicYouTubeTranscript(body.video_id,{signal:abort.signal});return send(res,200,t);}
 const study=await collectPublicYouTube(body.video_id,{signal:abort.signal});if(study.records.length)study.notices.unshift('Public comments retrieved by the demo-device reader. Availability requires the demo Mac to stay online.');send(res,200,study);}finally{active--;}
 }catch{if(!res.writableEnded)send(res,400,{error:'The public request could not finish.'});}
});
server.requestTimeout=35000;server.headersTimeout=10000;
server.listen(5178,'127.0.0.1',()=>console.log('GapLens public-comment relay listening on 127.0.0.1:5178; authentication required.'));
