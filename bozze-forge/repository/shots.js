// Schermate per la pagina: node shots.js <cartella dell'export web> <cartella di uscita>
const {chromium}=require('playwright');const srv=require('./srv2.js');
const K='allenamenti:v1',out=process.argv[3],u='http://localhost:8124';const NOW=new Date('2027-01-14T18:20:00+01:00').getTime(); // un giovedì a metà mese: calendario pieno
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const base={viewport:{width:390,height:844},deviceScaleFactor:+process.env.DPR||2,serviceWorkers:'block',locale:'en-US',timezoneId:'Europe/Rome'};
(async()=>{const b=await chromium.launch();
const c0=await b.newContext(base),q=await c0.newPage();await c0.clock.install({time:NOW});await q.goto(u);await q.waitForFunction(K=>localStorage.getItem(K),K);await wait(800);const s=JSON.parse(await q.evaluate(K=>localStorage.getItem(K),K));await c0.close();
if(process.env.DUMP)console.log(JSON.stringify({plans:s.plans.map(p=>[p.id,p.name,p.routine,p.days.map(d=>[d.id,d.name,d.items.length])]),sess:s.sessions.map(x=>[x.title,new Date(x.start).toISOString(),x.entries.map(e=>e.exId+':'+e.sets.length)]),schedule:s.schedule,settings:s.settings}));
const n=NOW,D=864e5;s.hasSample=false;s.settings={...s.settings,ptOn:true,restOn:true,name:'Alex',theme:'dark'};
for(const l of [s.plans,s.sessions,s.measures])l.forEach(x=>{delete x.sample});s.plans.forEach(p=>{delete p.note});
const old=[1,2].flatMap(w=>s.sessions.map((x,i)=>({...x,id:x.id+'w'+w,start:x.start-w*35*D,end:x.end-w*35*D,entries:x.entries.map(e=>({...e,sets:e.sets.map(t=>({...t,w:Math.round(t.w*(1-.07*w)/2.5)*2.5}))}))})));
const key=t=>new Date(t+36e5).toISOString().slice(0,10);
const up=s.plans.find(p=>!p.routine),rt=s.plans.find(p=>p.routine&&p.days[0].circuits?.length);
s.schedule={};[0,2,4,7,9,11,14,16].forEach((d,i)=>{s.schedule[key(n+d*D)]=d===9?{planId:rt.id}:{planId:up.id,dayId:up.days[i%2].id}});
const mk=(id,name,ago,k,note)=>({id,name,note,local:true,lastReceived:n-ago*D,sessions:s.sessions.slice(0,12-k).map((x,i)=>({...x,id:id+i,start:x.start-ago*D+D,end:x.end-ago*D+D}))});
const all=s.sessions;s.clients=[mk('c1','Emma',1,0,'Goal: first pull-up. Easy on the left knee.'),mk('c2','Marco',2,3),mk('c3','Sofia',3,5),{id:'c4',name:'James',local:true,lastReceived:0,sessions:[]}];
const cp=(id,c,name)=>({...up,id,shareId:id,name,clientId:c});
s.plans.push(cp('x1','c1','Strength foundations'),cp('x2','c1','Holiday plan, no gym'),cp('x3','c2','Push and legs'),cp('x4','c3','Back to training'),cp('x5','c4','First month'));
s.sessions=[...all,...old];
const act={...s,active:{id:'a',title:'Strength · Upper body',start:n-1.5e6,entries:[{exId:'bench',exName:'Bench press',target:'4 × 6-8',sets:[{w:75,r:8,done:true},{w:75,r:7,done:true},{w:75,r:6,done:false}]},{exId:'row_bb',exName:'Barbell row',target:'3 × 10',sets:[{w:60,r:8,done:false}]}]}};
const full={...act,active:{...act.active,start:n-58*6e4,entries:all[1].entries.map((e,i)=>({...e,sets:e.sets.map(t=>({...t,done:true,w:i<2?t.w+2.5:t.w}))}))}};
const J=[['home','/',s,0],['session','/session',act,0],['circuit','/plan/'+rt.id,s,0],['progress','/progress',s,0],['muscles','/progress',s,560],['done','/session',full,0],['calendar','/calendar',s,0],['exercise','/exercise/bench',s,0],['plans','/routine',s,0],['pt','/pt',s,0],['client','/clients/c1',s,0],['client-plan','/plan/x1',s,0],['client-progress','/clients/c1',s,900],['body','/measures',s,0]].flatMap(j=>[[...j,'dark'],[...j,'light']]).filter(j=>!process.env.ONLY||process.env.ONLY.split(',').includes(j[0]));
await Promise.all(J.map(async([k,r,st,sc,look])=>{st={...st,settings:{...st.settings,theme:look}};if(k==='session')st={...st,restUntil:n+80000};const c=await b.newContext({...base,colorScheme:look,storageState:{cookies:[],origins:[{origin:u,localStorage:[{name:K,value:JSON.stringify(st)}]}]}});await c.clock.install({time:n});const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',k,e.message));await p.goto(u+r);await wait(4500);if(k==='done'){await p.getByText('Finish workout',{exact:false}).last().click();await wait(6500)}if(sc){await p.mouse.move(180,350);await p.mouse.wheel(0,sc);await wait(900)}if(process.env.BOXES){require('fs').writeFileSync(`${out}/${k}-${look}.json`,JSON.stringify(await p.evaluate(()=>({b:[...document.querySelectorAll('[class*=glass]')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round).concat(e.innerText.replace(/\s+/g,' ').slice(0,40),getComputedStyle(e).borderRadius)}),svg:[...document.querySelectorAll('svg')].filter(e=>e.getBoundingClientRect().width>90).map(e=>e.outerHTML)}))))}
await p.screenshot({path:`${out}/${k}-${look}.png`})}));
await b.close();srv.close();process.exit()})().catch(e=>{console.error(e);process.exit(1)})
