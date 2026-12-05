import {rolldown} from 'rolldown';
import {mkdir,cp,writeFile,readFile,chmod} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(process.argv[2]||join(root,'dist-portable'));
await mkdir(output,{recursive:true});
const bundle=await rolldown({input:join(root,'backend/local-server.ts'),platform:'node'});
await bundle.write({file:join(output,'server.mjs'),format:'esm',codeSplitting:false});await bundle.close();
await cp(join(root,'apps/extension/.output/demo'),join(output,'public'),{recursive:true});
await mkdir(join(output,'public/downloads'),{recursive:true});
const meta=JSON.parse(await readFile(join(root,'apps/extension/package.json'),'utf8'));
await cp(join(root,`apps/extension/.output/gaplensextension-${meta.version}-chrome.zip`),join(output,'public/downloads/gaplens-extension.zip'));
await cp(join(root,'.env.example'),join(output,'.env.example'));
await cp(join(root,'apps/extension/src/assets/fonts/OFL.txt'),join(output,'FONT-LICENSE.txt'));
await writeFile(join(output,'start.mjs'),`import {createLocalServer} from './server.mjs';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
const root=fileURLToPath(new URL('./',import.meta.url));
process.chdir(root);
if(existsSync('.env'))process.loadEnvFile('.env');
const raw=process.env.GAPLENS_PORT||'5194';
if(!/^\\d+$/.test(raw)||Number(raw)<1024||Number(raw)>65535)throw Error('GAPLENS_PORT must be 1024-65535.');
const server=createLocalServer(fileURLToPath(new URL('./public/',import.meta.url)),process.env);
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port '+raw+' is busy. Close the other GapLens window or set GAPLENS_PORT in .env.':e.message);process.exitCode=1;});
server.listen(Number(raw),'127.0.0.1',()=>console.log('GapLens is ready: http://127.0.0.1:'+raw+'/  (Ctrl+C to stop)'));
`);
await writeFile(join(output,'Start GapLens.command'),`#!/bin/zsh
cd "$(dirname "$0")"
export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "Please install Node.js 22.12+ first: https://nodejs.org/"
  read "?Press Enter to close."
  exit 1
fi
node start.mjs &
gaplens_pid=$!
trap 'kill "$gaplens_pid" 2>/dev/null' EXIT INT TERM
sleep 1
if kill -0 "$gaplens_pid" 2>/dev/null; then
  gaplens_port=$(node -e 'const f=require("fs");if(f.existsSync(".env"))process.loadEnvFile(".env");process.stdout.write(process.env.GAPLENS_PORT||"5194")')
  open "http://127.0.0.1:$gaplens_port/"
  wait "$gaplens_pid"
else
  read "?Press Enter to close."
fi
`);await chmod(join(output,'Start GapLens.command'),0o755);
await writeFile(join(output,'Start GapLens.bat'),'@echo off\r\ncd /d "%~dp0"\r\nnode start.mjs\r\npause\r\n');
console.log('Portable app created:',output);
