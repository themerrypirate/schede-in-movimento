// Idee per le prime due immagini: node ideas.js <schermate DPR 2> <schermate DPR 5 con BOXES> <uscita>
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const src=fs.readFileSync(__dirname+'/banners.js','utf8');
const K=new Function('require','__dirname','process',src.slice(0,src.indexOf('const hero='))+';return {css,sparks,phone,flame,icon,url,SHAPE}')(require,__dirname,process);
const {css,sparks,phone,flame,icon,url}=K;const hi=path.resolve(process.argv[3]),out=path.resolve(process.argv[4]);
const box=(k,i)=>JSON.parse(fs.readFileSync(`${hi}/${k}.json`)).b.find(b=>b[2]>100&&b[4].startsWith(i));
const at=(k,[x,y,w,h],r,X,Y,W,rot=0,z=3,extra='')=>{const s=W/w;return `<div class="k" style="left:${X}px;top:${Y}px;width:${W}px;height:${h*s}px;border-radius:${r*s}px;transform:${extra||`rotate(${rot}deg)`};z-index:${z};overflow:hidden"><img src="${url(`${hi}/${k}.png`,'image/png')}" style="position:absolute;width:${390*s}px;left:${-x*s}px;top:${-y*s}px"></div>`};
const cut=(k,i,...a)=>{const b=box(k,i);return at(k,b.slice(0,4),parseFloat(b[5]),...a)};
const body=(k,n)=>{const s=JSON.parse(fs.readFileSync(`${hi}/${k}.json`)).svg.filter(x=>x.includes('0 0 200 432'))[n];return s};
const man=(k,n,x,y,h)=>`<div style="position:absolute;left:${x}px;top:${y}px;height:${h}px;width:${h*200/432}px;z-index:2;filter:drop-shadow(0 0 46px rgba(255,110,0,.55))">${body(k,n)}</div>`;
const more=`.k{position:absolute;box-shadow:0 34px 70px rgba(0,0,0,.55),0 0 50px rgba(255,110,0,.22)}.back{z-index:1!important}.ink{background:linear-gradient(180deg,#3a4152,#171a22 50%,#4a5266 58%,#1b1f29);-webkit-background-clip:text;color:transparent}
.l{background:radial-gradient(60% 80% at 0 0,#ffd98a,transparent),radial-gradient(60% 90% at 100% 20%,#b9d2ff,transparent),radial-gradient(70% 70% at 50% 115%,#ff9a4d,transparent),#f4eef8!important}`;
const C=(h,inner,c='')=>`<div class="c ${c}" style="width:1600px;height:${h}px">${inner}</div>`;
const T=(x,y,size,cls,t,al='left',w='auto')=>`<h2 class="${cls}" style="position:absolute;left:${x}px;top:${y}px;width:${w}${w==='auto'?'':'px'};text-align:${al};font-size:${size}px;z-index:6;white-space:nowrap">${t}</h2>`;
const P=(x,y,size,t,col='#d9deea',al='left',w='auto')=>`<p style="position:absolute;left:${x}px;top:${y}px;width:${w}${w==='auto'?'':'px'};text-align:${al};font-size:${size}px;color:${col};z-index:6">${t}</p>`;
const I=(x,y,w)=>`<img src="${icon}" width="${w}" style="position:absolute;left:${x}px;top:${y}px;z-index:6;filter:drop-shadow(0 12px 34px rgba(255,110,0,.5))">`;
const glow=(x,y,d,o=.5)=>`<div style="position:absolute;left:${x-d/2}px;top:${y-d/2}px;width:${d}px;height:${d}px;background:radial-gradient(closest-side,rgba(255,120,0,${o}),transparent)"></div>`;
const sub='Free. No account. Works offline.',N='#3b4150';
const J={
// 1 la copertina del secondo giro
A1:C(860,sparks(60,1600,860)+flame(1120,170,430)+I(90,150,132)+T(90,304,250,'steel','Forge')+T(90,545,84,'fire','Your strength.')+P(90,648,38,sub)+phone('home-dark',700,80,500,-3,3)),
// 2 manifesto: il nome a tutta larghezza, il telefono davanti
A2:C(860,sparks(60,1600,860)+glow(800,430,1100,.55)+T(0,26,480,'steel back','Forge','center',1600)+phone('home-dark',560,385,480,0,8)+T(80,690,76,'fire','Forge your<br>strength.')+P(1110,700,40,'Free. No account.<br>Works offline.','#d9deea','right',410)),
// 3 da vicino: solo il riquadro dell'allenamento, enorme
A3:C(860,sparks(70,1600,860)+glow(1000,520,1300,.4)+I(90,70,170)+T(300,62,210,'steel','Forge')+T(840,86,76,'fire','Your strength.')+P(842,178,36,sub)+cut('home-dark','A ·',245,300,1110,0,3,'perspective(2200px) rotateY(-14deg) rotateX(8deg) rotate(1deg)')),
// 4 chiara
A4:C(860,sparks(30,1600,860)+I(90,150,132)+T(90,304,250,'ink','Forge')+T(90,545,84,'fire','Your strength.')+P(90,648,38,sub,N)+flame(1130,60,400)+phone('home-light',800,110,520,4,3),'l'),
// 5 solo fiamma e nome, senza telefono
A5:C(700,sparks(80,1600,700)+glow(800,260,1000,.5)+flame(655,50,290)+T(0,345,250,'steel','Forge','center',1600)+P(0,590,42,'Your training, your data. '+sub,'#d9deea','center',1600)),
// B1 il corpo al centro, grande
B1:C(820,sparks(40,1600,820)+glow(800,420,1100,.35)+man('muscles-dark',0,455,40,740)+man('muscles-dark',1,805,40,740)+T(70,90,118,'steel','Train<br>hard.')+T(1180,90,118,'fire','See it<br>grow.','right',350)+cut('muscles-dark','TIME',70,560,330)+cut('muscles-dark','LIFTED',1200,560,330)),
// B2 tre passi, solo riquadri
B2:C(580,sparks(30,1600,640)+[['Plan it.','home-dark',[20,96,350,222],22],['Do it.','session-dark',[20,236,350,203],22],['Beat it.','done-dark',[20,242,350,201],22]].map(([t,k,b,r],i)=>T(70+i*505,70,96,i===2?'fire':'steel',t)+at(k,b,r,70+i*505,210,450)).join('')),
// B3 un telefono e i riquadri che escono
B3:C(820,sparks(40,1600,820)+glow(800,480,1000,.5)+phone('session-dark',600,60,400,0,3)+cut('done-dark','New record',60,300,500,-4,4)+cut('progress-light','Last 30',1040,130,490,4,4)+T(1050,600,92,'fire','See it grow.')+T(70,600,92,'steel','Train hard.')),
};
(async()=>{const b=await chromium.launch(),g=await b.newPage({viewport:{width:1600,height:900}});
for(const[k,h]of Object.entries(J)){if(process.env.ONLY&&!process.env.ONLY.split(',').includes(k))continue;
await g.setContent(`<style>${css}${more}</style>${h}`);await g.evaluate(()=>document.fonts.ready);await g.waitForTimeout(400);await g.locator('.c').screenshot({path:`${out}/${k}.png`,omitBackground:true})}
// Fogli numerati, una sotto l'altra
for(const[n,l]of[['idee-immagine-in-alto',{1:'A2',2:'A3',3:'A4',4:'A5',5:'A1'}],['idee-seconda-immagine',{A:'B1',B:'B2',C:'B3'}]]){
await g.setContent(`<style>${css}body{background:#fff;width:1680px;padding:40px}h3{font:800 64px B;color:#1f2328;margin:34px 0 14px}img{display:block;width:1600px}</style><div id="s">${Object.entries(l).map(([t,k])=>`<h3>${t}</h3><img src="${url(`${out}/${k}.png`,'image/png')}">`).join('')}</div>`);await g.evaluate(()=>document.fonts.ready);await g.waitForTimeout(500);await g.screenshot({path:`${out}/${n}.png`,fullPage:true})}
await b.close()})()
