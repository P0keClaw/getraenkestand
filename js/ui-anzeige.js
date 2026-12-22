'use strict';
/* Kundenanzeige: Preistafel und laufender Bon */
let dispFor=null,dispLast=null,dispTm=0;
function displayHTML(){
  const ps=[...Sync.peers.values()].filter(p=>p.role!=='display').sort((a,b)=>b.last-a.last);
  const p=ps.find(x=>x.d===dispFor)||ps.find(x=>x.o&&orderOf(x.o))||ps[0];
  const v=p&&p.o?orderOf(p.o):null,c=v?calc(v):null,name=esc(Doc.cfg('name','')||Doc.ws.name);
  const head=`<header class="dp-h"><h1>${name}</h1>${ps.length>1?`<button type="button" class="dp-who" data-act="dispPick">${p?esc(p.n):''}</button>`:''}<button type="button" class="ib dp-x" data-act="dispExit" aria-label="Anzeige beenden">${ico('x')}</button></header><div class="awn"></div>`;
  if(c&&c.any)return `${head}<div class="dp-o" data-k="o"><ul>${c.lines.map(l=>`<li data-k="${l.key}" data-leave="y"><b>${l.q}×</b><span>${esc(l.emoji)} ${esc(l.name)}</span><span>${eur(l.sum)}</span></li>`).join('')}
    ${c.disc?`<li data-k="disc"><b></b><span>${v.m.disc.free?'Aufs Haus':'Rabatt'}</span><span>−${eur(c.disc)}</span></li>`:''}${c.depN?`<li data-k="dep" class="sub"><b>${c.depC}×</b><span>Pfand</span><span>${eur(c.depN)}</span></li>`:''}
    ${c.depR?`<li data-k="ret" class="sub"><b>${c.retC}×</b><span>Pfand zurück</span><span>−${eur(c.depR)}</span></li>`:''}</ul>
    <div class="dp-t"><span>${c.total<0?'Du bekommst':'Summe'}</span><roll-num v="${eur(Math.abs(c.total))}"></roll-num></div></div>`;
  if(dispLast)return `${head}<div class="dp-ty" data-k="ty${dispLast.h}"><p>Danke!</p>${dispLast.change>.004?`<span>Rückgeld</span><b>${eur(dispLast.change)}</b>`:''}${kitOn()?`<span>Deine Nummer</span><b>${bookNo(dispLast)}</b>`:''}</div>`;
  return `${head}<div class="dp-m" data-k="m">${cats().map(k=>{const l=items().filter(i=>i.cat===k.id&&!i.out);return l.length?`<section data-k="${k.id}" style="--c:${catVar(k.id)}"><h2>${esc(k.name)}</h2>${l.map(i=>`<div data-k="${i.id}"><span>${esc(i.emoji)} ${esc(i.name)}${depOf(i)?` <small>+${eur(depOf(i))} Pfand</small>`:''}</span><i></i><b>${happy()&&i.hp!=null?`<s>${eur(i.price)}</s> `:''}${eur(priceOf(i))}</b></div>`).join('')}</section>`:'';}).join('')}</div>`;
}
function displayBooked(ch){
  const k=[...ch].find(x=>x[0]==='b'),b=k&&bookings().find(x=>'b:'+x.id===k);
  if(!b||b.void||Date.now()-b.at>60000||(dispFor&&b.dev!==dispFor))return;
  dispLast=b;clearTimeout(dispTm);dispTm=setTimeout(()=>{dispLast=null;render();},12000);
}
ACT.dispPick=()=>{
  const ps=[...new Map([...Sync.peers.values()].filter(p=>p.role!=='display').map(p=>[p.d,p])).values()];
  const s=openSheet({title:'Kasse wählen',cls:'small',body:()=>`<div class="menu">${ps.map(p=>`<button type="button" data-d="${p.d}">${avatar(p)}${esc(p.n)}</button>`).join('')}</div>`});
  s.w.addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(b){dispFor=b.dataset.d;s.close();render();}});
};
ACT.dispExit=()=>{location.hash='';if(opener)close();setTimeout(()=>location.reload(),80);};
