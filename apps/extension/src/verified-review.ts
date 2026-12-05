import snapshot from './verified-headphones.json';
import type {SocialStudy} from '@gaplens/types';
export const VERIFIED_REVIEW_URL='https://www.bilibili.com/video/BV1xorbBwEyk/';
export const verifiedReview=snapshot as SocialStudy;
const translations=[
 'The background noise on Beijing’s subway is usually above 80 dB. With the Pro, I can hear the audio at around 60 dB if I am not trying to catch every detail. The AirPods 4 noise cancellation still is not enough in noisy environments; it is more suited to ordinary indoor malls.',
 'I already have an Apple Watch S11, so the earbud heart-rate feature does not add much for me. I was deciding between the 4 and Pro 3. The earlier models were uncomfortable, so I tried the 3. It feels much more secure: the Pro 2 used to fall out easily. I do not notice much else. Both the 4 and Pro 3 are good; prioritize wearing comfort when choosing.',
 'As soon as the Pro 3 came out, I sold my AirPods 4 and bought the 3 without hesitation. The 4 would not stay securely in my ears. In a crowded train-station waiting hall, its noise cancellation struggled and sounded sharper and noisier than leaving cancellation off.',
];
export const verifiedTranslations=Object.fromEntries(snapshot.records.map((record,i)=>[record.id,translations[i]||'']));

export const verifiedContextSummary='A consumer review comparing AirPods 4 and AirPods Pro 3, including fit, noise cancellation and everyday listening. This is a curated English summary of the captured Chinese post context, not an audience comment.';
