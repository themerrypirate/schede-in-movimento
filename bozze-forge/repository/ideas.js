// Motti a confronto sulle stesse due immagini: node ideas.js <schermate> <uscita>
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const src=fs.readFileSync(__dirname+'/banners.js','utf8');
const {css,coverOf,trainOf}=new Function('require','__dirname','process',src.slice(0,src.indexOf('const hero='))+';return {css,coverOf,trainOf}')(require,__dirname,process);
const out=path.resolve(process.argv[3]);
const cover=coverOf;
const train=trainOf;
const off='Free. No account. Works offline.';
const S={'motti-immagine-in-alto':[cover,[
['1','Every workout counts.',off,'Ogni allenamento conta.'],
['2','Your training, your way.',off,'Il tuo allenamento, a modo tuo.'],
['3','Built rep by rep.',off,'Costruito una ripetizione alla volta.'],
['4','Train. Track. Improve.',off,'Allenati. Segna. Migliora.']]],
'motti-seconda-immagine':[train,[
['A','Log your sets.','See your progress.','Every muscle you train lights up.','Segna le serie. Guarda i progressi. — Ogni muscolo che alleni si accende.'],
['B','From first set','to new record.','Your last weights are always in sight.','Dalla prima serie al nuovo record. — Gli ultimi pesi sono sempre in vista.'],
['C','Know what','you trained.','And what you left behind.','Sai cosa hai allenato. — E cosa hai trascurato.'],
['D','Less guessing.','More lifting.','Forge remembers your last weights.','Meno dubbi, più pesi. — Forge ricorda gli ultimi che hai usato.']]]};
(async()=>{const b=await chromium.launch(),g=await b.newPage({viewport:{width:1680,height:900}});
for(const[n,[f,l]]of Object.entries(S)){
await g.setContent(`<style>${css}body{background:#fff;padding:40px;width:1680px}h3{font:800 54px B;color:#1f2328;margin:36px 0 14px}h3 span{font-weight:600;font-size:42px;color:#57606a;margin-left:18px}</style>${l.map(r=>`<h3>${r[0]}<span>${r.at(-1).replace(' — ',' ')}</span></h3>${f(r.slice(1,-1))}`).join('')}`);
await g.evaluate(()=>document.fonts.ready);await g.waitForTimeout(400);await g.screenshot({path:`${out}/${n}.png`,fullPage:true})}
await b.close()})()
