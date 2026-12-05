import {canonicalVideoUrl,type VideoStudyInput} from '@gaplens/core';
import catalog from './reference-videos.json';
/** Curated metadata matching only; never attach unrelated generic videos to a new topic. */
export function referencesFor(input:VideoStudyInput){
 const context=input.name+' '+input.post.title+' '+input.post.description+' '+input.signals.slice(0,5).map(s=>s.raw_evidence).join(' ');
 const topic=/python|编程基础/i.test(context)?'python':/recipe|cooking|ingredient|measurement|tablespoon|烹饪|食谱|用量|食材/i.test(context)?'cooking':/portfolio|website|html|css|deploy|responsive|starter file|source code|网页|网站|源码|部署/i.test(context)?'web':null;
 return topic?catalog.filter(v=>v.topic===topic&&canonicalVideoUrl(v.url)!==canonicalVideoUrl(input.post.url)).slice(0,2):[];
}
