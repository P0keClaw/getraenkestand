'use strict';
/* Verlauf, Belege, Ausgabe */
let logQ='',logF='all',logMax=60;

VIEWS.verlauf=()=>{
  const all=bookings(),q=logQ.trim().toLowerCase(),users=[...new Set(all.map(b=>b.by).filter(Boolean))];
  const list=all.filter(b=>(logF==='all'||(logF==='void'?b.void:logF==='karte'?b.pay==='karte':b.by===logF.slice(2)))&&
    (!q||bookNo(b)===q||(bookText(b)+' '+b.label+' '+b.note+' '+b.by).toLowerCase().includes(q)));
  let day='';
  const f=(k,t)=>`<button type="button" class="chip${logF===k?' on':''}" data-act="logFilter" data-a="${esc(k)}">${esc(t)}</button>`;
  return `<div class="page"><header class="pg-h"><h1>Verlauf</h1><label class="search on">${ico('search')}<input type="search" placeholder="Nummer, Artikel, Name" value="${esc(logQ)}" data-in="logQ" aria-label="Verlauf durchsuchen"></label></header>
    ${all.length?`<div class="chips">${f('all','Alle')}${Doc.cfg('card',false)?f('karte','Karte'):''}${all.some(b=>b.void)?f('void','Storniert'):''}${users.length>1?users.map(u=>f('u:'+u,u)).join(''):''}</div>`:''}
    ${list.length?`<div class="log">${list.slice(0,logMax).map(b=>{const d=dayKey(b.at),h=d!==day?`<h2 data-k="d${d}">${dayName(d)}</h2>`:'';day=d;
      return h+`<button type="button" class="lg${b.void?' void':''}" data-k="${b.id}" data-act="openBook" data-a="${b.id}">
        <span class="lg-n">${bookNo(b)}</span><span class="lg-m"><span class="lg-t">${esc(bookText(b))||'Ohne Artikel'}</span>
        <small>${fTime(b.at)}${b.by?` · ${esc(b.by)}`:''}${b.label?` · ${esc(b.label)}`:''}${b.pay==='karte'?' · Karte':''}${b.free?' · aufs Haus':''}${b.void?' · storniert':''}</small></span>
        <span class="lg-v">${eur(b.total)}</span></button>`;}).join('')}</div>
      ${list.length>logMax?`<button type="button" class="btn wide" data-act="logMore">Weitere anzeigen (${list.length-logMax})</button>`:''}`
    :`<div class="empty">${ico('receipt-text')}<p>${all.length?'Kein Treffer.':'Noch keine Buchungen.'}</p></div>`}</div>`;
};
Object.assign(ACT,{
  logFilter(_,a){logF=a;logMax=60;render();},
  logMore(){logMax+=100;render();},
  openBook(_,a){receiptSheet(a);},
});

/* ---------- Beleg ---------- */
function receiptHTML(b){
  const r=(a,v,c='')=>`<div class="${c}"><span>${a}</span><span>${v}</span></div>`;
  return `<div class="rc"><h3>${esc(Doc.cfg('name','')||Doc.ws.name)}</h3><p>Nr. ${bookNo(b)} · ${fFull(b.at)}${b.by?`<br>Bedient von ${esc(b.by)}`:''}${b.label?`<br>${esc(b.label)}`:''}</p>
    <div class="rc-l">${b.lines.map(l=>r(`${l.q}× ${esc(l.name)}`,eur(l.q*l.p))).join('')}
    ${b.disc?r(b.free?'Aufs Haus':'Rabatt','−'+eur(b.disc)):''}${b.depN?r(`Pfand ${b.depC}×`,eur(b.depN)):''}${b.rets.map(l=>r(`${l.q}× Pfand zurück`,'−'+eur(l.q*l.p))).join('')}</div>
    <div class="rc-s">${r(b.total<0?'Ausgezahlt':'Summe',eur(Math.abs(b.total)),'b')}${b.tip?r('Trinkgeld',eur(b.tip)):''}${r('Zahlart',b.pay==='karte'?'Karte':'Bar')}${b.given!==null?r('Gegeben',eur(b.given)):''}${b.change>.004?r('Rückgeld',eur(b.change)):''}</div>
    ${b.note?`<p>${esc(b.note)}</p>`:''}${b.void?`<p class="v">Storniert ${fFull(b.void.at)}, ${esc(b.void.by)}</p>`:''}<p class="fine">Kein TSE-Beleg</p></div>`;
}
const receiptText=b=>[Doc.cfg('name','')||Doc.ws.name,`Nr. ${bookNo(b)}, ${fFull(b.at)}`,...b.lines.map(l=>`${l.q}× ${l.name}  ${eur(l.q*l.p)}`),
  b.disc?`${b.free?'Aufs Haus':'Rabatt'}  −${eur(b.disc)}`:'',b.depN?`Pfand ${b.depC}×  ${eur(b.depN)}`:'',...b.rets.map(l=>`${l.q}× Pfand zurück  −${eur(l.q*l.p)}`),
  `Summe  ${eur(b.total)}`].filter(Boolean).join('\n');
function receiptSheet(id){
  const get=()=>bookings().find(b=>b.id===id);
  if(!get())return;
  const s=openSheet({id:'book',title:'Buchung '+bookNo(get()),cls:'small',body:()=>{const b=get();if(!b)return '<p class="lead">Buchung wurde zurückgenommen.</p>';
    return `${receiptHTML(b)}<div class="grid2"><button type="button" class="btn" data-r="share">${ico('share-2')}Teilen</button><button type="button" class="btn" data-r="print">${ico('printer')}Drucken</button>
      <button type="button" class="btn" data-r="again">${ico('repeat')}Nochmal</button><button type="button" class="btn ${b.void?'':'danger'}" data-r="void">${ico(b.void?'rotate-ccw':'ban')}${b.void?'Storno aufheben':'Stornieren'}</button></div>`;}});
  s.w.addEventListener('click',async e=>{
    const t=e.target.closest('[data-r]'),b=get();if(!t||!b)return;
    if(t.dataset.r==='share')shareText('Beleg',receiptText(b));
    if(t.dataset.r==='print')printHTML(receiptHTML(b),'bonprint');
    if(t.dataset.r==='again'){s.close();hideLast();againBook(b);setView('kasse');}
    if(t.dataset.r==='void'){
      if(!b.void&&!await ask({title:'Buchung stornieren?',text:`Nr. ${bookNo(b)} über ${eur(b.total)}. Bestand, Barbestand und Auswertung werden korrigiert.`,ok:'Stornieren',danger:true}))return;
      voidBook(id,!b.void);beep('undo');s.render();
    }
  });
}

/* ---------- Ausgabe ---------- */
const waited=t=>{const m=Math.max(0,Math.floor((Date.now()-t)/60000));return m<1?'gerade eben':m<60?m+' Min.':Math.floor(m/60)+' Std. '+(m%60)+' Min.';};
VIEWS.ausgabe=()=>{
  const open=openTickets(),done=tickets().filter(t=>t.k&&t.k.done).sort((a,b)=>b.k.at-a.k.at).slice(0,8);
  const sum={};open.forEach(t=>t.lines.forEach(l=>{const s=sum[l.name]=sum[l.name]||{q:0,e:l.emoji};s.q+=l.q;}));
  return `<div class="page wide"><header class="pg-h"><h1>Ausgabe</h1><span class="dim">${plural(open.length,'Bestellung','Bestellungen')} offen</span></header>
    ${open.length?`<div class="sumline">${Object.keys(sum).map(n=>`<span data-k="${esc(n)}"><b>${sum[n].q}×</b> ${esc(n)}</span>`).join('')}</div>
    <div class="tks">${open.map(t=>{const m=(Date.now()-t.at)/60000;return `<article class="tk${m>=10?' late':m>=5?' mid':''}" data-k="${t.id}" data-leave="y"><header><b>${bookNo(t)}</b><span>${ico('clock')}${waited(t.at)}</span></header>
      ${t.label?`<p class="tk-l">${esc(t.label)}</p>`:''}<ul>${t.lines.map(l=>`<li><b>${l.q}×</b><span>${esc(l.emoji)} ${esc(l.name)}</span></li>`).join('')}</ul>${t.note?`<p class="note">${ico('sticky-note')}${esc(t.note)}</p>`:''}
      <button type="button" class="btn main wide" data-act="done" data-a="${t.id}">${ico('check')}Fertig</button></article>`;}).join('')}</div>`
    :`<div class="empty">${ico('chef-hat')}<p>Alles ausgegeben.</p></div>`}
    ${done.length?`<h2>Zuletzt fertig</h2><div class="log">${done.map(t=>`<div class="lg" data-k="${t.id}"><span class="lg-n">${bookNo(t)}</span><span class="lg-m"><span class="lg-t">${esc(bookText({...t,rets:[]}))}</span><small>${fTime(t.k.at)} · ${esc(t.k.by)}</small></span><button type="button" class="ib" data-act="undone" data-a="${t.id}" aria-label="Zurückholen">${ico('undo-2')}</button></div>`).join('')}</div>`:''}</div>`;
};
Object.assign(ACT,{
  done(_,a){setDone(a,true);haptic(20);beep('tap');},
  undone(_,a){setDone(a,false);}
});
