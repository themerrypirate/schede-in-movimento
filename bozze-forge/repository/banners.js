// Compone le immagini della pagina: node banners.js <cartella delle schermate>
// L'icona è docs/icon.svg: se cambia, basta rilanciare questo file.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const raw=path.resolve(process.argv[2]),F=path.join(__dirname,'../../expo/node_modules/@expo-google-fonts/barlow-condensed');
const url=(f,t)=>`data:${t};base64,${fs.readFileSync(f).toString('base64')}`;
const shot=k=>url(`${raw}/${k}.png`,'image/png'),icon=url(__dirname+'/docs/icon.svg','image/svg+xml');
const face=(w,f)=>`@font-face{font-family:B;font-weight:${w};src:url(${url(`${F}/${f}`,'font/ttf')})}`;
// Scintille sempre uguali a ogni giro
let q=7;const rnd=()=>(q=(q*16807)%2147483647)/2147483647;
const sparks=(n,W,H)=>Array.from({length:n},()=>{const s=2+rnd()*5,y=rnd();return `<i style="left:${rnd()*W}px;top:${H*(.25+.75*y)}px;width:${s}px;height:${s*(1+rnd()*1.5)}px;opacity:${.25+.7*y}"></i>`}).join('');
const css=`${face(600,'600SemiBold/BarlowCondensed_600SemiBold.ttf')}${face(800,'800ExtraBold/BarlowCondensed_800ExtraBold.ttf')}
*{margin:0;box-sizing:border-box}body{background:transparent;font-family:B}
.c{position:relative;overflow:hidden;border-radius:36px;color:#fff;background:
radial-gradient(60% 70% at 50% 112%,rgba(255,106,0,.62),rgba(255,90,0,.18) 55%,transparent),
radial-gradient(50% 80% at 0 0,rgba(208,138,16,.5),transparent),radial-gradient(50% 90% at 100% 10%,rgba(38,84,170,.55),transparent),radial-gradient(45% 80% at 5% 100%,rgba(96,40,130,.5),transparent),#111318}
.c:after{content:"";position:absolute;inset:0;border-radius:36px;border:2px solid;border-color:rgba(255,255,255,.16) rgba(255,140,30,.45) rgba(255,122,0,.8) rgba(255,255,255,.1)}
i{position:absolute;border-radius:50%;background:#ffb13b;box-shadow:0 0 10px 3px rgba(255,120,0,.8)}
.p{position:absolute;border-radius:46px;padding:9px;background:linear-gradient(145deg,#7d838f,#20242c 30%,#15181e 65%,#ff8a1c);box-shadow:0 40px 70px rgba(0,0,0,.6),0 0 60px rgba(255,110,0,.16)}
.p img{display:block;width:100%;border-radius:38px}
.steel{background:linear-gradient(180deg,#fff 15%,#dfe5f2 48%,#8d97ad 56%,#eef1f8 90%);-webkit-background-clip:text;color:transparent}
.fire{background:linear-gradient(180deg,#ffc24a,#ff8a14 50%,#ff5a00);-webkit-background-clip:text;color:transparent}
h1,h2{font-weight:800;text-transform:uppercase;line-height:.92}p{font-weight:600}`;
const phone=(k,x,y,w,r,z=1)=>`<div class="p" style="left:${x}px;top:${y}px;width:${w}px;transform:rotate(${r}deg);z-index:${z}"><img src="${shot(k)}"></div>`;
const C=(h,x)=>`<div class="c" style="width:1600px;height:${h}px">${x}</div>`;
const coverOf=([m,sub])=>C(760,sparks(45,1600,760)+`<div style="position:absolute;left:110px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;z-index:5"><img src="${icon}" width="168" style="display:block;filter:drop-shadow(0 10px 28px rgba(255,110,0,.45))"><h1 class="steel" style="font-size:180px;margin-top:26px;letter-spacing:-1px">Forge</h1><h2 class="fire" style="font-size:58px;margin-top:10px">${m}</h2><p style="font-size:34px;margin-top:20px;color:#d9deea">${sub}</p></div>`+phone('home-dark',735,70,375,0,3)+phone('session-light',1150,120,375,0,2));
const trainOf=pose=>{q=99;return C(815,sparks(36,1600,815)+`<div style="position:absolute;left:0;right:0;top:46px;text-align:center;z-index:5"><h2 style="font-size:92px"><span class="steel">Train. Track.</span> <span class="fire">Improve.</span></h2><p style="font-size:36px;margin-top:14px;color:#d9deea">See what you train, and what you forget.</p></div>`+['picker-dark','map-light',pose,'balance-light'].map((k,i)=>phone(k,76+i*371,232,335,0,3))  .join(''))};
const hero=coverOf(['Built rep by rep.','Free. No account. Works offline.']);
// Due fotogrammi: l'esercizio si muove come nell'app
const train=trainOf('exercise-dark'),train2=trainOf('exercise-dark-2');
const say=(x,a,b,t,size=124)=>`<div style="position:absolute;left:${x}px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;z-index:5"><h2 class="steel" style="font-size:${size}px">${a}</h2><h2 class="fire" style="font-size:${size}px">${b}</h2><p style="font-size:38px;line-height:1.25;margin-top:26px;color:#d9deea">${t}</p></div>`;
const pt=`<div class="c" style="width:1600px;height:640px">${sparks(26,1600,640)}${say(90,'Coach','your people.','Write a plan, send a link, follow their progress.')}${phone('client-plan-light',1185,110,345,0,2)}${phone('client-dark',800,60,345,0,3)}</div>`;
const J={hero,train,train2,pt};
(async()=>{const b=await chromium.launch(),g=await b.newPage({viewport:{width:1600,height:900}});
for(const[k,h]of Object.entries(J)){await g.setContent(`<style>${css}</style>${h}`);await g.evaluate(()=>document.fonts.ready);await g.waitForTimeout(200);await g.locator('.c').screenshot({path:`${raw}/../${k}.png`,omitBackground:true})}
await b.close();
require('child_process').execFileSync('python3',['-c',`import sys
from PIL import Image
o=lambda k:Image.open(f'{sys.argv[1]}/../{k}.png')
for k in ['hero','pt']:o(k).save(f'{sys.argv[2]}/{k}.webp',quality=90,method=6)
o('train').save(f'{sys.argv[2]}/train.webp',save_all=True,append_images=[o('train2')],duration=1140,loop=0,quality=88,method=6)`,raw,__dirname+'/docs'])})()
