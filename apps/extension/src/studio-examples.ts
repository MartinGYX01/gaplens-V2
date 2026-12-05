import type {EvidenceSignal,SocialStudy,Competitor} from '@gaplens/types';
const examples=[
 {id:'earbuds',name:'Earbuds for everyday life',category:'Consumer tech',caption:'Great sound is only half the story.',platform:'TikTok' as const,comments:[
 'Love the sound, but my ears hurt halfway through a lecture.',
 'I switched to an open-ear pair. Comfort matters more on my commute.',
 'The battery does not last through a full day on campus.',
 'I manually swap to my old wired pair when the battery dies.',
 'I would pay for a pair I can comfortably wear for three hours.',
 'The noise cancellation works for me. I just wish the fit was better.',
 ]},
 {id:'skincare',name:'A skincare routine that fits',category:'Beauty & daily care',caption:'The routine looks simple. The experience is not always.',platform:'Instagram' as const,comments:[
 'The product stings my skin. I wish there was a clearer beginner guide.',
 'I switched to a simpler routine with fewer steps.',
 'The price is too expensive for something I cannot try first.',
 'I manually patch test everything before using it on my face.',
 'I would pay for a smaller trial size before buying a full bottle.',
 'Even a small amount irritates my skin. I wish choosing a suitable formula were easier.',
 ]},
 {id:'community',name:'A workshop worth showing up for',category:'Community & events',caption:'Interest is high. Getting through the door is the problem.',platform:'Facebook' as const,comments:[
 'I manually search three different pages to find the workshop location.',
 'The booking queue is too long and I cannot save a place for a friend.',
 'I switched to a smaller local group because registration was clearer.',
 'I would pay for a single booking that includes the materials.',
 'The instructor is excellent. The wait at check-in is frustrating.',
 'I wish all the setup steps were in one message.',
 ]},
 {id:'subscription',name:'A subscription that earns its place',category:'Apps & everyday tools',caption:'People want the result, without another expensive bundle.',platform:'X' as const,comments:[
 'The subscription is too expensive when I only use one feature.',
 'I switched to the free version. The full bundle is not worth it for me.',
 'I would pay for the export feature on its own.',
 'The price keeps going up, but I cannot afford another monthly bill.',
 'I manually copy my notes into another app to save them offline.',
 'Search is useful. I just wish I could buy a smaller plan.',
 ]},
 {id:'cooking',name:'A recipe you can actually follow',category:'Food & learning',caption:'A beautiful video is not always a useful lesson.',platform:'YouTube' as const,comments:[
 'The tutorial is too fast and I cannot follow the measurements.',
 'The explanation is unclear for a beginner. I need a complete example.',
 'I manually pause each step and write the ingredients on paper.',
 'I switched to a course that shows each step in real time.',
 'I would pay for a printable recipe with substitutions.',
 'The food looks great. I wish the lesson included a smaller portion.',
 ]},
 {id:'learning',name:'Learning beyond the highlight reel',category:'Learning & student life',caption:'A good tutorial should leave you able to do something.',platform:'Xiaohongshu' as const,comments:[
 'The tutorial is too fast. I cannot follow without a worked example.',
 'I manually pause every few seconds and write the steps in my notes.',
 'I switched to another course because the lessons were clearer.',
 'I would pay for the practice files and complete examples.',
 'I wish the lessons worked offline on my commute.',
 'The explanations are helpful. I just need a beginner exercise.',
 ]},
];
export const EXAMPLES=['skincare','community','subscription','earbuds','cooking','learning'].map(id=>examples.find(e=>e.id===id)!);
export function exampleStudy(id:string){const example=[...CREATOR_EXAMPLES,...examples].find(x=>x.id===id)||CREATOR_EXAMPLES[0]!;const product:Competitor={id:'studio-demo-'+example.id,name:example.name,website:'https://example.com/gaplens-demo/'+example.id,category:example.category,tracking:false};const study:SocialStudy={mode:'demo',post:{platform:example.platform,url:product.website,title:example.name,creator:'Illustrative creator',description:example.caption},records:[],access:'collected',metadata_status:'collected',coverage:example.comments.length+' invented comments for an interactive demonstration. These are not real platform feedback or market findings.',notices:[],fetched_at:new Date().toISOString()};const signals:EvidenceSignal[]=example.comments.map((raw,i)=>({id:product.id+'-'+i,competitor_id:product.id,source:example.platform,source_record_id:product.id+'-'+i,author_id:'Sample participant '+String(i+1).padStart(2,'0'),raw_evidence:raw,source_url:product.website,timestamp:'',timestamp_status:'unknown',captured_at:new Date().toISOString(),signal_type:'pain',gap_id:null,evidence_strength:'indirect',confidence:.2,provenance:'sample',review_status:'pending'}));return{product,study,signals};}

const tutorialComments=`Where can I download the starter files?
Could you put a direct download link in the description?
I cannot find the source code for this project.
The project file link is missing. Can you add it?
Please show which starter file we should open first.
Is there a GitHub repo or a zip of the final project?
The download link in the pinned comment is broken.
I need the practice files to follow along.
Can you explain how to download the project without using GitHub?
Where are the images and fonts you used?
How do I deploy the finished website?
The tutorial ends before publishing. Could you show that part?
Can you make a follow-up on getting a public URL?
Which hosting option should a beginner use?
Please show the whole deployment process.
My site works locally. How do I get a live link?
What settings do I need when publishing this project?
I wish you had shown the final site on another device.
Can we see the mobile layout too?
The responsive step is too fast for me to follow.
How do I stop the horizontal scrolling on my phone?
Please show the phone version next to the desktop version.
The menu is not working on my small screen. What did I miss?
Could you explain the mobile breakpoints step by step?
I need a complete example of the responsive CSS.
How would this look on a narrow phone screen?
The section at 4:10 is too fast. I have to pause every few seconds.
Please slow down when you change the layout settings.
I cannot follow the jump between these two files.
The explanation of the component structure is unclear.
Could you add timestamps for each stage?
The intro is too slow; I wanted to see the finished example first.
A quick recap after the difficult step would help.
You skipped a step when creating the folder. Can you show it?
Please make a complete beginner example without cutting the setup.
I need a worked example with the exact files shown.
Can you show the whole process from a blank folder?
A short practice task at the end would be useful.
The music is too loud over the explanation.
I cannot hear the narration clearly on my phone speaker.
The audio gets too quiet during the coding section.
Please reduce the background music when you explain the settings.
Could you add subtitles? I watch on the bus without sound.
The on-screen text is too small to read on mobile.
The captions miss some of the file names.
Please zoom in when you type the commands.
Can you compare this publishing method with a simpler one?
What is the difference between this layout approach and CSS grid?
I would love a comparison showing the same page built both ways.
This is a helpful starting point. The finished page looks great.
The explanation of spacing was useful, thank you.
I followed the first half and it worked for me.
Love the simple layout and the clear example at the beginning.
The color section was helpful.
Great tutorial. The final result gave me a goal to work toward.
I like how you show the browser and the editor side by side.
The recap at the end is useful.
The template subscription is too expensive for me.
My laptop battery does not last through the day.
I am saving this for the weekend.`.split('\n');
const shortComments=`Could you add the source files?
Where do I download the final project?
Please share the image assets.
The starter file link is broken.
How do I publish this after finishing?
Can you show the deployment settings more slowly?
Which public URL should I send to a friend?
The mobile result looks different. How did you make the menu?
Please show the responsive CSS in a complete example.
I cannot follow the phone layout section.
The text is too small on my phone. Can you zoom in?
How do you test the page at a narrow screen width?
Can you show the mobile breakpoint step by step?
My button is not visible on a small screen.
The desktop version is great, but the mobile explanation is unclear.
Please make a full follow-up on responsive design.
How can I stop the horizontal overflow on mobile?
I need a beginner example for the menu.
The setup is too fast to follow.
Please slow down the part where you change files.
Could you explain why you chose those settings?
Can you add timestamps for setup and deployment?
A complete worked example would help.
Please show a practice exercise after the tutorial.
The narration is too quiet at the start.
I cannot hear the explanation over the music.
Can you add captions with the exact file names?
The subtitles are missing during the final steps.
Could you compare the two layout options?
Which publishing option is easiest for a beginner?
Helpful tutorial. I got the basic page working.
Love the short introduction.
The spacing explanation was clear and useful.
Great example of a clean portfolio.
The split view makes it easy to watch.
This was helpful, thank you.
I like the final mobile preview.
The worked example is useful.
The chapter labels are great.
I saved this to try later.`.split('\n');
export const CREATOR_EXAMPLES=[
 {id:'creator-tutorial',name:'Build your first portfolio website',category:'Tutorial creator',caption:'60 invented comments reveal requests for files, publishing help and clearer steps.',platform:'YouTube' as const,comments:tutorialComments},
 {id:'recipe-short',name:'Build and publish a portfolio: quick walkthrough',category:'Tutorial creator',caption:'40 invented comments, with a different mix of mobile and explanation requests.',platform:'YouTube' as const,comments:shortComments},
 {id:'cooking',name:'A recipe you can actually follow',category:'Food & learning',caption:'A beautiful video is not always a useful lesson.',platform:'YouTube' as const,comments:examples.find(e=>e.id==='cooking')!.comments.concat(["Could you show the ingredient amounts in grams?", "Please explain the pan temperature before adding the food.", "How can I make this recipe for one person?", "I cannot follow the quick cuts between the cooking steps.", "Could you add captions for the ingredient names?", "The music is too loud to hear the instructions.", "Please show how the mixture should look at each step.", "Where can I download the printable recipe?", "I need the oven temperature and cooking time on screen.", "Could you show a beginner version with fewer ingredients?", "What can I use instead of butter?", "Please explain the difference between teaspoons and tablespoons.", "The ingredient text is too small on my phone.", "Could you show the complete process without skipping steps?", "I wish the recipe included a shopping list.", "Please show how to check whether the food is fully cooked.", "Can you make a follow-up explaining the common mistakes?", "The explanation is helpful, but I need a slower worked example."])},
];
