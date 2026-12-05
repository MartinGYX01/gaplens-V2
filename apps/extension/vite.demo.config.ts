import { defineConfig, loadEnv } from 'vite';
import { intelligenceMiddleware } from '../../backend/intelligence/api.ts';
import {readFile} from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
export default defineConfig(({ mode }) => {
  const downloads=(server:any)=>server.middlewares.use(async(req:any,res:any,next:any)=>{if(req.url!=='/downloads/gaplens-extension.zip'){next();return;}try{const meta=JSON.parse(await readFile(new URL('./package.json',import.meta.url),'utf8'));const zip=await readFile(new URL('./.output/gaplensextension-'+meta.version+'-chrome.zip',import.meta.url));res.setHeader('Content-Type','application/zip');res.setHeader('Content-Disposition','attachment; filename=GapLens-Chrome-'+meta.version+'.zip');res.setHeader('Cache-Control','no-store');res.end(zip);}catch{res.statusCode=503;res.end('Build the demo extension before downloading.');}});
  const env = { ...process.env, ...loadEnv(mode, fileURLToPath(new URL('../../', import.meta.url)), '') };
  return {
  root: fileURLToPath(new URL('./entrypoints/sidepanel', import.meta.url)),
  base: './',
  plugins: [{ name: 'gaplens-local-api', configureServer(server) { downloads(server);server.middlewares.use(intelligenceMiddleware(env, () => { const address = server.httpServer?.address(); return address && typeof address === "object" ? address.port : 5173; })); }, configurePreviewServer(server) { downloads(server);server.middlewares.use(intelligenceMiddleware(env, () => { const address = server.httpServer?.address(); return address && typeof address === "object" ? address.port : 5173; })); } }],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: { outDir: '../../.output/demo', emptyOutDir: true },
  };
});
