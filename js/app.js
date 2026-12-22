'use strict';
/* Start, Navigation, Ereignisse */
var view='kasse',goal=view;   // goal: Ziel, solange ein Übergang läuft
const isDisplay=location.hash==='#anzeige';
const NAV=[['kasse','Kasse','store'],['ausgabe','Ausgabe','chef-hat'],['verlauf','Verlauf','history'],['auswertung','Auswertung','chart-column'],['angebot','Angebot','tag'],['einstellungen','Einstellungen','settings']];

let rq=0;
function render(){if(!rq)rq=requestAnimationFrame(renderNow);}
function renderNow(){
  cancelAnimationFrame(rq);rq=0;if(!Doc.ws)return;
  if(isDisplay){morph($('#view'),displayHTML());return;}
  if(drag)return;
  if(view==='ausgabe'&&!kitOn()){view='kasse';if(goal==='ausgabe')goal=view;}
  document.body.dataset.view=view;
  morph($('#nav'),navHTML());morph($('#top'),topHTML());
  if(view==='kasse')renderKasse();else morph($('#view'),`<div class="v" data-k="${view}">${VIEWS[view]()}</div>`);
  sheets.forEach(s=>s.render());
}
function renderAll(){$('#view')._html=null;renderNow();}
function navHTML(){
  const n=kitOn()?openTickets().length:0;ticketN=n;
  return `<div class="logo" aria-hidden="true"><img src="icon-192.png" alt="" width="40" height="40"></div>${NAV.filter(([k])=>k!=='ausgabe'||kitOn()).map(([k,t,i])=>`<button type="button" data-k="${k}" class="nv${view===k?' on':''}${k==='einstellungen'?' end':''}" data-act="view" data-a="${k}" ${view===k?'aria-current="page"':''}>${ico(i)}<span>${t}</span>${k==='ausgabe'&&n?`<b class="nb" data-k="n${n}">${n}</b>`:''}</button>`).join('')}`;
}
function topHTML(){
  const ms=Sync.members(),st=Sync.state;
  return `<span class="t-name">${esc(Doc.cfg('name','')||Doc.ws.name)}</span>
    <button type="button" class="team ${st}" data-act="team" aria-label="Team${STATE[st]?', '+STATE[st]:''}">${st==='off'?`${ico('user-plus')}<span>Team</span>`:`<i class="st"></i><span class="avs">${avatar({n:myName(),c:me.col})}${ms.slice(0,4).map(p=>avatar(p,p.a?'away':'')).join('')}</span>${ms.length>4?`<span>+${ms.length-4}</span>`:''}${ms.length?'':`<span>${STATE[st]}</span>`}`}</button>
    <button type="button" class="ib gear" data-act="view" data-a="einstellungen" aria-label="Einstellungen">${ico('settings')}</button>`;
}
function setView(v){
  if(v===goal){render();return;}
  goal=v;
  const go=()=>{view=goal;document.body.classList.remove('bon-open');if(view==='einstellungen')loadWsList();renderNow();$('#view').scrollTop=0;};
  if(document.startViewTransition&&!calm()&&!document.hidden){const t=document.startViewTransition(go);[t.ready,t.finished,t.updateCallbackDone].forEach(p=>p.catch(()=>{}));}else go();
  Sync.hello();
}
ACT.view=(_,a)=>setView(a);
ACT.closeSheet=()=>topSheet()?.close();

/* ---------- Eingaben ---------- */
let hold=0,held=false,hx=0,hy=0,tabbed=false;   // tabbed: Fokus per Tastatur gesetzt
document.addEventListener('click',e=>{
  if(held){held=false;e.preventDefault();e.stopPropagation();return;}
  const el=e.target.closest('[data-act]');
  if(el&&!el.disabled&&ACT[el.dataset.act])ACT[el.dataset.act](el,el.dataset.a);
  else if(document.body.classList.contains('bon-open')&&!e.target.closest('#bon,#dock,#sheets,#toasts'))document.body.classList.remove('bon-open');
},true);
document.addEventListener('pointerdown',e=>{
  held=tabbed=false;const el=e.target.closest('[data-hold]');if(!el||e.button>0)return;
  hx=e.clientX;hy=e.clientY;clearTimeout(hold);
  hold=setTimeout(()=>{held=true;haptic(25);ACT[el.dataset.hold](el,el.dataset.a);},480);
});
document.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-hx,e.clientY-hy)>10)clearTimeout(hold);});
['pointerup','pointercancel','scroll'].forEach(n=>document.addEventListener(n,()=>clearTimeout(hold),true));
document.addEventListener('contextmenu',e=>{
  const el=e.target.closest('[data-hold]');if(!el)return;e.preventDefault();clearTimeout(hold);
  if(!held&&e.pointerType!=='touch')ACT[el.dataset.hold](el,el.dataset.a);
});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.in;if(k&&INP[k])INP[k](e.target,e.target.dataset.a);});
document.addEventListener('change',e=>{const k=e.target.dataset&&e.target.dataset.in;if(k&&CHG[k])CHG[k](e.target,e.target.dataset.a);});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(topSheet())topSheet().close();else if(document.body.classList.contains('bon-open'))document.body.classList.remove('bon-open');else if(query){query='';render();}return;}
  if(e.key==='Tab')tabbed=true;
  if(topSheet()||isDisplay||e.ctrlKey||e.metaKey||e.altKey)return;
  const inp=e.target.matches('input,textarea,select');
  if(inp&&e.key==='Enter'&&e.target.id==='q'){const l=tileList();if(l.length===1){$(`.tile[data-k="${l[0].id}"] .t-b`)?.click();query='';e.target.value='';render();}return;}
  if(inp||view!=='kasse')return;
  if(/^[1-9]$/.test(e.key)){const i=tileList()[e.key-1];if(i)$(`.tile[data-k="${i.id}"] .t-b`)?.click();}
  else if(e.key==='Enter'&&!(tabbed&&e.target.closest('button'))){e.preventDefault();ACT.checkout();}
  else if(e.key==='n'||e.key==='N'){if(calc(curOrder()).any)ACT.newOrder();}
  else if(e.key==='/'){e.preventDefault();$('#q').focus();}
});

let rz=0;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(render,120);});

/* ---------- Installation & Updates ---------- */
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEv=e;render();});
addEventListener('appinstalled',()=>toast('App installiert'));
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data==='neu')toast('Neue Fassung bereit',{act:'Neu laden',ms:20000,cb:()=>location.reload()});});
}

/* ---------- Start ---------- */
Doc.on((ch,from)=>{
  if(ch.has('cfg:name')&&Doc.cfg('name','')){Doc.ws.name=Doc.cfg('name','');DB.saveWs(Doc.ws);}
  if(isDisplay)displayBooked(ch);else if(!from.local)remoteFx(ch,from);
  render();
});
(async()=>{
  applyPrefs();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{applyPrefs();render();});
  await bootStore();
  if(isDisplay){document.body.classList.add('display');Sync.role='display';}
  openCur();renderNow();document.body.classList.add('ready');
  Sync.local();syncWake();
  const j=parseJoin(location.hash);
  if(j){
    history.replaceState(null,'',location.pathname+location.search);
    if(j.code!==Doc.ws.code){doJoin(j.code,j.relay);return;}
  }
  if(Doc.ws.code&&Sync.can())Sync.start(Doc.ws.code,Doc.ws.relay);
  setInterval(()=>{if(view==='ausgabe'||isDisplay)render();},20000);
})();
