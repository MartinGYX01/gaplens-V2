import type {EvidenceSignal,SocialPost} from '@gaplens/types';
import {authoredText,behaviorEvidence,evidenceStats} from './product-report';

const themes=[
 {id:'comfort',title:'Comfort & fit',re:/comfort|fit\b|hurt|painful|ear\b|earbuds?|headphones?|skin|sting|greasy|irritat|size|耳|佩戴|戴不牢|疼|刺激|油腻|尺码/i,pain:/hurt|painful|uncomfort|(?<!never )(?<!not )(?<!don.t )(?<!doesn.t )falls? out|(?:won.t|will not|would not) stay.{0,15}(?:secure|in)|too (?:tight|loose)|sting|irritat|greasy|wish.{0,25}fit|fit.{0,25}(?:bad|better|wrong)|疼|不舒服|不牢|容易掉|硌|刺激|油腻/i,action:'Test the experience over a full session, not just the first impression.',test:'Ask people to try it during a lecture, commute or daily routine. Record when discomfort begins and what they use instead.',feature:'Fit and comfort'},
 {id:'reliability',title:'Reliability in everyday use',re:/battery|charg|disconnect|reliab|crash|break|durab|noise|cancel|电池|续航|充电|断连|降噪|坏/i,pain:/dies?|died|drop|disconnect|doesn.t work|does not work|stops?|break|too (?:short|weak)|crash|doesn.t last|does not last|poor|没电|不够|断连|坏|一般|不行|摆烂|吵|差/i,action:'Focus on the failure that interrupts the real routine.',test:'Repeat the reported use case with the same device or setting. Compare failures, recovery effort and the available alternatives.',feature:'Reliability and performance'},
 {id:'value',title:'Price versus perceived value',re:/price|cost|pay|paid|expensive|worth|refund|subscription|cheap|afford|价格|付费|贵|便宜|退钱|退款|值|买|购买/i,pain:/expensive|too much|can.t afford|not worth|refund|overpriced|贵|不值|退款|买不起/i,action:'Identify the outcome people value before testing a price.',test:'Show one specific improvement and a real trial offer. Record acceptance and objections; a comment about price is not a sale.',feature:'Price and value'},
 {id:'learning',title:'Clarity & learning outcomes',re:/learn|lesson|tutorial|exam|explain|beginner|course|example|理解|教程|课程|学习|讲解|示例|例子/i,pain:/confus|unclear|can.t follow|too fast|no example|hard to|不懂|太快|没有例子|看不懂|难/i,action:'Make the promised result concrete and easy to try.',test:'Give a beginner one short task and a worked example. Measure completion without extra help, rather than views or likes.',feature:'Learning experience'},
 {id:'effort',title:'Friction in the routine',re:/manually|workaround|wait|queue|packag|save|search|clean|carry|setup|step|offline|shipping|手动|排队|等待|包装|保存|搜索|清洗|携带|步骤|离线|发货/i,pain:/manually|too long|hard|difficult|can.t|slow|mess|wait|queue|手动|麻烦|太久|等|排队|不方便/i,action:'Remove the repeated step people already work around.',test:'Compare the current routine with a small prototype. Count steps, time and whether people choose to use it again.',feature:'Convenience and effort'},
 {id:'trust',title:'Trust & expectations',re:/ad\b|sponsor|claim|privacy|trust|fake|promise|honest|advert|mislead|广告|隐私|信任|虚假|宣传|承诺|骗/i,pain:/fake|mislead|disappoint|doesn.t match|overpromise|骗|虚假|失望|不符/i,action:'Show the trade-off that the post leaves unanswered.',test:'Compare the stated promise with the actual routine. Let users inspect the result and describe what would change their decision.',feature:'Trust and expectations'},
] as const;
const explicitPain=/\b(?:wish|hate|annoy|frustrat|problem|struggle|too expensive|too slow|can.t|cannot|uncomfort|hurt|not worth|doesn.t|does not|hard to|disappoint)|麻烦|不方便|太贵|疼|不舒服|不够|不能|不支持|难用|失望|广告|断连|太慢|硌|不牢|不行|摆烂/i;
/** Explainable draft: captures expressed friction, never assumes every comment is a complaint. */
export function createSocialInsights(records:EvidenceSignal[],post?:SocialPost){
 const contextText=(post?.title||'')+' '+(post?.description||'');
 const skincare=/skincare|skin care|beauty|护肤/i.test(contextText);
 const workshop=/workshop|booking|event|活动|报名/i.test(contextText);
 const subscription=/subscription|monthly plan|订阅/i.test(contextText);
 const recipe=/recipe|cooking|食谱|烹饪/i.test(contextText);
 const audience=records.filter(r=>r.author_role!=='creator');
 const clusters=themes.map(t=>{
  const related=audience.filter(r=>t.re.test(authoredText(r.raw_evidence)));
  const pain=related.filter(r=>t.pain.test(authoredText(r.raw_evidence)));
  return {...t,...(skincare&&t.id==='comfort'?{title:'Sensitivity & routine fit',action:'Clarify suitability before asking people to commit to a full routine.',test:'Test a clear suitability guide and a smaller trial format. Ask users what is missing from the current explanation, and compare understanding before purchase.'}:{}),...(workshop&&t.id==='effort'?{title:'Booking & attendance friction',action:'Put the location, booking steps and included materials in one clear confirmation.',test:'Ask a first-time attendee to find the location and book a place without help. Compare missed steps and check-in time with the current process.'}:{}),...(subscription&&t.id==='value'?{action:'Test a smaller plan around the specific feature people say they use.',test:'Offer a focused plan beside the current bundle. Ask which outcome earns its price, and measure actual trial acceptance rather than treating pay expressions as sales.'}:{}),...(recipe&&t.id==='learning'?{action:'Make measurements and complete steps easy to follow beside the video.',test:'Give a beginner the recipe plus a pause-friendly worked example. Observe whether they can complete one portion without looking elsewhere for missing instructions.'}:{}),related,pain};
 }).filter(t=>t.related.length).sort((a,b)=>b.pain.length-a.pain.length||b.related.length-a.related.length);
 const pain=audience.filter(r=>explicitPain.test(authoredText(r.raw_evidence))||themes.some(t=>t.pain.test(authoredText(r.raw_evidence))&&t.re.test(authoredText(r.raw_evidence))));
 const behaviors={switching:behaviorEvidence(audience,'switching'),workaround:behaviorEvidence(audience,'workaround'),money:behaviorEvidence(audience,'money')};
 const context=[post?.title,post?.description].filter(Boolean).join('\n');
 const features=themes.filter(t=>t.re.test(context)||records.some(r=>t.re.test(r.raw_evidence))).map(t=>({label:t.feature,basis:t.re.test(context)?'Post context':'Captured comments'}));
 const stats=evidenceStats(records);
 return {creatorComments:records.filter(r=>r.author_role==='creator').length,clusters,pain,behaviors,features,stats,top:clusters.find(t=>t.pain.length),sample:records.length>0&&records.every(r=>r.provenance==='sample')};
}
