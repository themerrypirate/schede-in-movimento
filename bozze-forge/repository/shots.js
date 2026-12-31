const {chromium}=require('playwright');require('./srv2.js');const K='allenamenti:v1';const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const u='http://localhost:8124';const base={viewport:{width:390,height:800},deviceScaleFactor:2,serviceWorkers:'block'};
const read=async loc=>{const c=await b.newContext({...base,locale:loc});const q=await c.newPage();await q.goto(u);await wait(1800);return JSON.parse(await q.evaluate(K=>localStorage.getItem(K),K))};
const [s,it]=await Promise.all([read('en-US'),read('it-IT')]);
console.log(s.plans.map(p=>p.name+' / '+p.days.map(d=>d.name)+' / '+p.note),s.sessions[0].title,s.sessions[0].entries.map(e=>e.exName));console.log(it.plans.map(p=>p.name),it.sessions[0].title,it.sessions[0].entries.map(e=>e.exName));
const n=Date.now(),D=864e5;s.hasSample=false;s.settings={...s.settings,ptOn:true,restOn:true,name:'Alex'};
for(const l of [s.plans,s.sessions,s.measures])l.forEach(x=>{delete x.sample});s.plans.forEach(p=>{delete p.note});
const up=s.plans.find(p=>!p.routine);
const mk=(id,name,ago,k,note)=>({id,name,note,local:true,lastReceived:n-ago*D,sessions:s.sessions.slice(k).map((x,i)=>({...x,id:id+i,start:x.start-(ago)*D+D,end:x.end-(ago)*D+D,title:x.title.replace('Strength A/B',name+'’s plan')}))});
s.clients=[mk('c1','Emma',1,0,'Goal: first pull-up. Easy on the left knee.'),mk('c2','Marco',2,3),mk('c3','Sofia',3,5),{id:'c4',name:'James',local:true,lastReceived:0,sessions:[]}];
const cp=(id,c,name)=>({...up,id,shareId:id,name,clientId:c});
s.plans.push(cp('x1','c1','Strength foundations'),cp('x2','c1','Holiday plan, no gym'),cp('x3','c2','Push and legs'),cp('x4','c3','Back to training'),cp('x5','c4','First month'));
const act={...s,active:{id:'a',title:'Strength · Upper body',start:n-1.5e6,entries:[{exId:'bench',exName:'Bench press',target:'4 × 6-8',sets:[{w:75,r:8,done:true},{w:75,r:7,done:true},{w:75,r:6,done:false}]},{exId:'row_bb',exName:'Barbell row',target:'3 × 10',sets:[{w:60,r:8,done:false}]}]}};
const rt=s.plans.find(p=>p.name==='Full-body circuit');
const J=[['home','/',s,'dark',0],['session','/session',act,'dark',0],['circuit','/plan/'+rt.id,s,'dark',330],['progress','/progress',s,'dark',560],['calendar','/calendar',s,'light',0],['pt','/pt',s,'dark',0],['client','/clients/c1',s,'dark',0],['client-plan','/plan/x1',s,'dark',0],['client-progress','/clients/c1',s,'dark',900],['body','/measures',s,'light',0]];
await Promise.all(J.map(async([k,r,st,m,sc])=>{if(k==='session')st.restUntil=Date.now()+80000;const c=await b.newContext({...base,locale:'en-US',colorScheme:m,storageState:{cookies:[],origins:[{origin:u,localStorage:[{name:K,value:JSON.stringify(st)}]}]}});const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',k,e.message));await p.goto(u+r);await wait(3500);if(sc){await p.mouse.move(180,350);await p.mouse.wheel(0,sc);await wait(700)}await p.screenshot({path:`repo/docs/${k}.png`})}));await b.close();
require('child_process').execSync(`python3 -c "
from PIL import Image
n='${J.map(j=>j[0]).join(' ')}'.split()
o=Image.new('RGB',(2000,1640))
for i,k in enumerate(n):o.paste(Image.open('repo/docs/'+k+'.png').convert('RGB').resize((390,800)),(i%5*400,i//5*820))
o.save('repo-shots.png')"`);process.exit()})().catch(e=>{console.error(e);process.exit(1)})
