const {chromium}=require('playwright');const fs=require('fs');
const I='#121419',P='#f5f1e8',A='#ffb52e';
const defs=`<defs><radialGradient id="ink" cx=".3" cy=".2" r="1"><stop offset="0" stop-color="#2a2e3a"/><stop offset="1" stop-color="#0f1116"/></radialGradient><linearGradient id="am" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffcb5c"/><stop offset="1" stop-color="#ff9d1f"/></linearGradient></defs>`;
// Half-disc patch: flat side up.
const patch=(x,y,r,f)=>`<path d="M${x-r} ${y}H${x+r}A${r} ${r} 0 0 1 ${x-r} ${y}z" fill="${f}"/>`;
const smile=(x,y,w,h,s,c)=>`<path d="M${x-w} ${y}Q${x} ${y+h} ${x+w} ${y}" fill="none" stroke="${c}" stroke-width="${s}" stroke-linecap="round"/>`;
const M={
1:['Occhiolino','url(#ink)',`<circle cx="345" cy="430" r="58" fill="${P}"/>${patch(655,385,112,A)}${smile(500,610,170,150,46,P)}`],
2:['Emoticon','url(#am)',`<circle cx="330" cy="382" r="62" fill="${I}"/><path d="M262 575H398V611A68 68 0 0 1 262 611z" fill="${I}"/><path d="M560 262Q760 500 560 738" fill="none" stroke="${I}" stroke-width="84" stroke-linecap="round"/>`],
3:['Anonimo','url(#ink)',`<circle cx="500" cy="500" r="290" fill="${P}"/><rect x="150" y="388" width="700" height="112" rx="10" fill="${A}"/>${smile(500,610,120,100,36,I)}`],
4:['Teschio','url(#ink)',`<path d="M500 215C335 215 235 325 235 470C235 560 280 620 345 650V715Q345 765 395 765H605Q655 765 655 715V650C720 620 765 560 765 470C765 325 665 215 500 215z" fill="${P}"/><circle cx="392" cy="480" r="58" fill="${I}"/>${patch(610,430,92,A)}${smile(500,645,78,52,26,I)}`],
5:['Password','${}',``],
};
M[5]=['Password','url(#ink)',`<circle cx="255" cy="455" r="58" fill="${P}"/><circle cx="500" cy="455" r="58" fill="${P}"/>${patch(745,410,100,A)}${smile(500,630,130,95,36,P)}`];
M[6]=['Orizzonte','url(#ink)',`${patch(500,470,270,A)}<path d="M150 470H850" stroke="${P}" stroke-width="34" stroke-linecap="round"/>`];
const svg=(bg,s)=>`<svg viewBox="0 0 1000 1000" width="1000" height="1000">${defs}<rect width="1000" height="1000" fill="${bg}"/>${s}</svg>`;
const banner=`<div style="width:1000px;height:300px;position:relative;overflow:hidden;background:radial-gradient(circle at 20% 0%,#2a2e3a,#0f1116 75%);color:${P};font-family:Inter,Arial,sans-serif;box-sizing:border-box;padding:70px 64px"><div style="font-size:58px;font-weight:700;letter-spacing:-2px;line-height:1">The Merry Pirate</div><div style="font-size:23px;line-height:1.5;margin-top:24px;color:#b9b6ae">Small apps, free for everyone.<br>No accounts, no ads, <span style="color:${A}">no treasure maps.</span></div><svg viewBox="200 330 600 420" style="position:absolute;right:56px;top:48px;width:290px">${M[1][2]}</svg></div>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1000,height:1000}});
delete M[5];delete M[6];
for(const k in M){await p.setContent('<style>body{margin:0}</style>'+svg(M[k][1],M[k][2]));await p.screenshot({path:`mod-${k}.png`})}
const q=await b.newPage({viewport:{width:1000,height:300},deviceScaleFactor:2});await q.setContent('<style>body{margin:0}</style>'+banner);await q.screenshot({path:'banner-mod.png'});
const d=n=>'data:image/png;base64,'+fs.readFileSync(n).toString('base64');
await p.setViewportSize({width:1160,height:600});await p.setContent(`<style>body{margin:0;background:#fff;font:600 20px Inter,Arial;color:#1f2328}div{display:grid;grid-template-columns:repeat(4,1fr);gap:22px;padding:28px}figure{margin:0;text-align:center}figure img{border-radius:50%}</style><div>${Object.entries(M).map(([k,[n]])=>`<figure><img src="${d(`mod-${k}.png`)}" width="200"> <img src="${d(`mod-${k}.png`)}" width="42"><figcaption>${k}. ${n}</figcaption></figure>`).join('')}</div><img src="${d('banner-mod.png')}" style="width:1104px;margin:0 28px 28px;border-radius:12px">`);await p.waitForTimeout(300);await p.screenshot({path:'moderno.png',fullPage:true});await b.close()})()
