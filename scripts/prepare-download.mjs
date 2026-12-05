import {cp,mkdir,readFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url),meta=JSON.parse(await readFile(new URL('apps/extension/package.json',root),'utf8'));
const target=new URL('apps/extension/.output/demo/downloads/',root);await mkdir(target,{recursive:true});
await cp(new URL(`apps/extension/.output/gaplensextension-${meta.version}-chrome.zip`,root),new URL('gaplens-extension.zip',target));
