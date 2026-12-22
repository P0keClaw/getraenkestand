'use strict';
/* Kasse: Artikel, Bon, Kassieren */
let query='';
const wide=()=>getComputedStyle($('#dock')).display==='none';
const tileList=()=>{
  const q=query.trim().toLowerCase();
  return items().filter(i=>q?i.name.toLowerCase().includes(q):prefs.filter==='all'||i.cat===prefs.filter);
};
const avatar=(p,cls='')=>`<b class="av ${cls}" style="--m:${memberCol(p.c??p.col)}" title="${esc(p.n||p.name||'')}">${esc(([...(p.n||p.name||'?')][0]||'?').toUpperCase())}</b>`;

VIEWS.kasse=()=>{
  if(prefs.filter!=='all'&&!catById(prefs.filter))prefs.filter='all';
  const cs=cats(),v=curOrder(),pc=pfandCats(),list=tileList();
  return `<div class="kasse">
    <div class="bar-top">
      ${cs.length>1?`<div class="tabs" role="tablist">
        <button type="button" role="tab" class="tab${prefs.filter==='all'?' on':''}" aria-selected="${prefs.filter==='all'}" data-act="filter" data-a="all">Alle</button>
        ${cs.map(c=>`<button type="button" role="tab" data-k="${c.id}" class="tab${prefs.filter===c.id?' on':''}" aria-selected="${prefs.filter===c.id}" style="--c:${catVar(c.id)}" data-act="filter" data-a="${c.id}"><i class="dot"></i>${esc(c.name)}</button>`).join('')}
      </div>`:'<div class="tabs"></div>'}
      <label class="search${query?' on':''}">${ico('search')}<input id="q" type="search" placeholder="Suchen" value="${esc(query)}" data-in="query" autocomplete="off" aria-label="Artikel suchen"></label>
    </div>
    ${happy()?`<div class="flag">${ico('sparkles')}Aktionspreise aktiv</div>`:''}
    ${pc.length?`<div class="pfand" aria-label="Pfand zurück"><span class="pfand-l">${ico('recycle')}<span>Pfand zurück</span></span>
      ${pc.map(c=>{const q=qtyOf(v,'r:'+c.id);return `<span class="pf${q?' on':''}" data-k="${c.id}" style="--c:${catVar(c.id)}">
        <button type="button" class="pf-p" data-act="add" data-a="r:${c.id}" data-d="1">${c.emoji?`<span class="em">${esc(c.emoji)}</span>`:''}<span class="pf-n">${esc(c.name)}</span><span class="pf-v">−${eur(c.dep)}</span>${q?`<b class="pf-q" data-k="q">${q}</b>`:''}</button>${q?`<button type="button" class="pf-m" data-act="add" data-a="r:${c.id}" data-d="-1" aria-label="${esc(c.name)} Pfand weniger">${ico('minus')}</button>`:''}</span>`;}).join('')}
    </div>`:''}
    <div class="grid">${list.map(i=>tile(i,v)).join('')}
      ${query?'':`<button type="button" class="tile free" data-k="_free" data-act="freeAmount">${ico('calculator')}<span class="t-n">Freier Betrag</span></button>`}
    </div>
    ${items().length?(list.length?'':`<div class="empty">Kein Treffer.</div>`):emptyMenu()}
  </div>`;
};
function emptyMenu(){
  if(Doc.ws.code&&!Doc.recs.size)return `<div class="empty">${ico('repeat')}<p>Warte auf Daten vom Team.</p><p class="dim">Mindestens ein Gerät der Sitzung muss online sein.</p></div>`;
  return `<div class="empty">${ico('tag')}<p>Noch keine Artikel.</p><button type="button" class="btn main" data-act="view" data-a="angebot">Artikel anlegen</button></div>`;
}
function tile(i,v){
  const q=qtyOf(v,'i:'+i.id),left=stockLeft(i),out=i.out||(left!==null&&left<=0&&!q),dep=depOf(i);
  return `<div class="tile${q?' on':''}${out?' out':''}" data-k="${i.id}" style="--c:${catVar(i.cat)};--ci:${catInk(i.cat)}">
    <button type="button" class="t-b" data-act="tap" data-a="${i.id}" data-hold="itemQuick" aria-label="${esc(i.name)}, ${eur(priceOf(i))}${q?', '+q+' im Bon':''}">
      <span class="t-top">${i.emoji?`<span class="em">${esc(i.emoji)}</span>`:''}${out?'<span class="t-out">Aus</span>':left!==null&&left<=20?`<span class="t-left${left<=5?' low':''}">noch ${Math.max(0,left)}</span>`:''}</span>
      <span class="t-n">${esc(i.name)}</span>
      <span class="t-p">${happy()&&i.hp!=null?`<s>${eur(i.price)}</s> `:''}${eur(priceOf(i))}${dep&&!v.m.nopf?`<small>+${eur(dep).replace(',00','')}</small>`:''}</span>
      ${q?`<b class="t-q" data-k="q">${q}</b>`:''}
    </button>
    ${q?`<button type="button" class="t-m" data-k="m" data-act="add" data-a="i:${i.id}" data-d="-1" aria-label="${esc(i.name)} weniger">${ico('minus')}</button>`:''}
  </div>`;
}

/* ---------- Bon ---------- */
function bonHTML(){
  const v=curOrder(),c=calc(v),os=openOrders(),here=Sync.at(cur),pay=here.find(p=>p.p),fol=Sync.follow&&Sync.members().find(p=>p.d===Sync.follow);
  const showTabs=os.length>1||c.any||Sync.members().length;
  const canSwap=c.depC>0&&(()=>{const n={};c.lines.forEach(l=>{if(l.dep)n[l.cid]=(n[l.cid]||0)+l.q;});return Object.keys(n).some(k=>n[k]!==qtyOf(v,'r:'+k));})();
  return `<div class="bons${showTabs?'':' solo'}" role="tablist" aria-label="Offene Bons">
      ${(os.some(o=>o.id===cur)?os:[...os,{id:cur,...EMPTY}]).map(o=>{const who=Sync.at(o.id),t=calc(o).total;return `<button type="button" role="tab" data-k="${o.id}" data-leave="x" class="bt${o.id===cur?' on':''}" aria-selected="${o.id===cur}" data-act="goOrder" data-a="${o.id}">
        <span class="bt-n">${esc(orderName(o.m))}</span><span class="bt-v">${who.some(p=>p.p)?'kassiert':isEmptyOrder(o)?'leer':eur(t)}</span>${who.length?`<span class="avs">${who.map(p=>avatar(p,'s')).join('')}</span>`:''}</button>`;}).join('')}
      <button type="button" class="ib bt-add" data-act="newOrder" aria-label="Neuer Bon" ${c.any?'':'disabled'}>${ico('plus')}</button>
      <button type="button" class="ib bon-x" data-act="bonClose" aria-label="Bon einklappen">${ico('x')}</button>
    </div>
    <div class="slot"></div>
    <div class="paper-w"><div class="paper" data-k="${cur}">
      <div class="p-h"><button type="button" class="p-t" data-act="renameOrder">${esc(orderName(v.m))}${ico('pencil')}</button>
        <button type="button" class="ib" data-act="orderMenu" aria-label="Bon-Optionen">${ico('ellipsis')}</button></div>
      ${fol?`<div class="note live" data-k="fol"><i class="dot" style="background:${memberCol(fol.c)}"></i>Gemeinsamer Bon mit ${esc(fol.n)}<button type="button" data-act="unfollow">Lösen</button></div>`:''}
      ${pay?`<div class="note live" data-k="pay"><i class="dot" style="background:${memberCol(pay.c)}"></i>${esc(pay.n)} kassiert gerade</div>`:''}
      ${v.m.note?`<button type="button" class="note" data-k="note" data-act="orderNote">${ico('sticky-note')}${esc(v.m.note)}</button>`:''}
      ${c.any?`<ul class="lines">${c.lines.map(l=>line(l,l.sum)).join('')}${c.rets.map(l=>line({...l,name:'Pfand '+l.cat,emoji:'↩'},-l.sum)).join('')}</ul>`
        :last&&!last._hide?lastBox():`<div class="p-empty">${ico('receipt-text')}<p>Artikel antippen</p></div>`}
      ${c.any?`<div class="sums">
        ${canSwap?`<button type="button" class="chip" data-act="swapPfand">${ico('repeat')}Becher getauscht</button>`:''}
        ${c.goods?`<div><span>Artikel</span><span>${eur(c.goods)}</span></div>`:''}
        ${c.disc?`<div><button type="button" class="lnk" data-act="orderDisc">${v.m.disc.free?'Aufs Haus':'Rabatt'+(v.m.disc.type==='pct'?' '+numIn(v.m.disc.val)+' %':'')}</button><span>−${eur(c.disc)}</span></div>`:''}
        ${c.depN?`<div><span>Pfand neu, ${c.depC}×</span><span>${eur(c.depN)}</span></div>`:v.m.nopf?`<div><button type="button" class="lnk" data-act="togglePfand">Ohne Pfand</button><span>0,00 €</span></div>`:''}
        ${c.depR?`<div><span>Pfand zurück, ${c.retC}×</span><span>−${eur(c.depR)}</span></div>`:''}
      </div>`:''}
      <div class="tot"><span>${c.total<-.004?'Auszahlen':'Summe'}</span><roll-num v="${eur(Math.abs(c.total))}"></roll-num></div>
    </div></div>
    <div class="bon-act"><button type="button" class="btn ghost" data-act="clearOrder" ${!isEmptyOrder(v)?'':'disabled'}>Leeren</button>
      <button type="button" class="btn pay" data-act="checkout" ${c.any?'':'disabled'}>${c.total<-.004?'Auszahlen':'Kassieren'}</button></div>`;
}
function line(l,sum){
  return `<li data-k="${l.key}" data-leave="y"><span class="l-n"><button type="button" data-act="lineQty" data-a="${l.key}"><span class="em">${esc(l.emoji||'')}</span>${esc(l.name)}</button></span>
    <span class="step"><button type="button" data-act="add" data-a="${l.key}" data-d="-1" aria-label="weniger">${ico('minus')}</button><b>${l.q}</b><button type="button" data-act="add" data-a="${l.key}" data-d="1" aria-label="mehr">${ico('plus')}</button></span>
    <span class="l-s">${eur(sum)}</span></li>`;
}
function lastBox(){
  const ch=last.change;
  return `<div class="last" data-k="last"><span class="stamp">${last.total<0?'Ausgezahlt':'Bezahlt'}</span>
    ${kitOn()?`<div class="big"><span>Nummer</span><b>${bookNo(last)}</b></div>`:''}
    ${ch>.004?`<div class="big"><span>Rückgeld</span><b>${eur(ch)}</b></div>`:`<div class="big"><span>${last.total<0?'Betrag':last.pay==='karte'?'Karte':'Bar'}</span><b>${eur(Math.abs(last.total+last.tip))}</b></div>`}
    <div class="row2"><button type="button" class="btn sm" data-act="undoLast">${ico('undo-2')}Rückgängig</button><button type="button" class="btn sm" data-act="receiptLast">${ico('receipt-text')}Beleg</button></div></div>`;
}
function dockHTML(){
  const c=calc(curOrder()),n=c.count+c.retC,others=openOrders().filter(o=>o.id!==cur).length;
  return `<button type="button" class="d-bon" data-act="bonOpen" aria-label="Bon anzeigen"><span class="d-ic">${ico('receipt-text')}${n?`<b data-k="n">${n}</b>`:''}</span>
      <span class="d-t"><small>${esc(orderName(curOrder().m))}${others?` · ${others} offen`:''}</small><roll-num v="${eur(Math.abs(c.total))}"></roll-num></span></button>
    <button type="button" class="btn pay" data-act="checkout" ${c.any?'':'disabled'}>${c.total<-.004?'Auszahlen':'Kassieren'}</button>`;
}
function renderKasse(){
  morph($('#view'),`<div class="v" data-k="kasse">${VIEWS.kasse()}</div>`);renderBon();
}
function renderBon(){
  if(view!=='kasse')return;
  morph($('#bon'),bonHTML());morph($('#dock'),dockHTML());
}

/* ---------- Aktionen ---------- */
let lastTap={};
const hideLast=()=>{if(last)last._hide=true;};
Object.assign(ACT,{
  filter(_,a){setPref('filter',a);query='';render();},
  tap(el,a){
    const i=itemById(a);if(!i)return;lastTap={a,t:performance.now()};
    const left=stockLeft(i);
    if(i.out||(left!==null&&left<=0)){haptic([20,40,20]);anim(el.closest('.tile'),[0,-6,6,-4,0].map(x=>({transform:`translateX(${x}px)`})),{duration:240});
      toast(`${i.name} ist ausverkauft`,i.out?{act:'Freigeben',cb:()=>patchRec('item',a,{out:false})}:{});return;}
    hideLast();addLine('i:'+a,1);haptic();beep('tap');
    const q=$('.t-q',el);anim(q,[{transform:'scale(1.45)'},{transform:'none'}],{duration:220});
  },
  add(el,a){
    /* schnelles Doppeltippen trifft das neue Minus */
    if(el.classList.contains('t-m')&&'i:'+lastTap.a===a&&performance.now()-lastTap.t<400)return ACT.tap($('.t-b',el.parentNode),lastTap.a);
    hideLast();addLine(a,+el.dataset.d);haptic();if(+el.dataset.d>0)beep('tap');
  },
  goOrder(_,a){if(a===cur)return;Sync.follow=null;hideLast();goOrder(a);render();},
  newOrder(){Sync.follow=null;hideLast();newOrder();render();},
  bonOpen(){document.body.classList.add('bon-open');},
  bonClose(){document.body.classList.remove('bon-open');},
  clearOrder(){
    const s=clearOrder();if(!s)return;haptic(20);
    toast('Bon geleert',{act:'Rückgängig',ms:5000,cb:()=>restoreOrder(s)});
  },
  swapPfand(){swapPfand();haptic();},
  togglePfand(){setMeta({nopf:!curOrder().m.nopf});topSheet()?.close();},
  async renameOrder(){
    const id=cur,n=await askText({title:'Bon benennen',label:'Name',value:curOrder().m.label,ph:'z. B. Tisch 4',max:30});
    if(n!==null&&id===cur)setMeta({label:n});
  },
  async orderNote(){
    topSheet()?.close();
    const id=cur,n=await askText({title:'Notiz',label:'Notiz zum Bon',value:curOrder().m.note,ph:'z. B. ohne Zwiebeln',max:120});
    if(n!==null&&id===cur)setMeta({note:n});
  },
  orderMenu(){
    const v=curOrder(),c=calc(v);
    openSheet({title:orderName(v.m),cls:'small',body:()=>`<div class="menu">
      <button type="button" data-act="orderNote">${ico('sticky-note')}Notiz</button>
      <button type="button" data-act="orderDisc" ${c.goods>0?'':'disabled'}>${ico('percent')}Rabatt oder aufs Haus</button>
      <button type="button" data-act="togglePfand">${ico('recycle')}${v.m.nopf?'Pfand berechnen':'Ohne Pfand'}</button>
      <button type="button" data-act="splitCalc" ${c.total>0?'':'disabled'}>${ico('users-round')}Betrag aufteilen</button>
      <button type="button" data-act="parkOrder" ${c.any?'':'disabled'}>${ico('history')}Parken, neuer Bon</button></div>`});
  },
  parkOrder(){topSheet()?.close();ACT.newOrder();toast('Bon geparkt');},
  orderDisc(){
    topSheet()?.close();
    const set=d=>{setMeta({disc:d});s.close();};
    const s=openSheet({title:'Rabatt',cls:'small',body:()=>`<div class="chips big">${[10,20,25,50].map(p=>`<button type="button" class="chip" data-p="${p}">${p} %</button>`).join('')}
      <button type="button" class="chip" data-free>${ico('gift')}Aufs Haus</button></div>
      <form data-static><label class="fld"><span>Betrag in Euro</span><input class="in" inputmode="decimal" autocomplete="off" placeholder="0,00"></label>
      <div class="row2"><button type="button" class="btn" data-none>Kein Rabatt</button><button class="btn main">Übernehmen</button></div></form>`});
    s.w.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
      if(b.dataset.p)set({type:'pct',val:+b.dataset.p});else if('free' in b.dataset)set({type:'pct',val:100,free:true});else if('none' in b.dataset)set(null);});
    $('form',s.w).onsubmit=e=>{e.preventDefault();const n=parseNum($('input',s.w).value);if(n>0)set({type:'abs',val:n});};
  },
  splitCalc(){
    topSheet()?.close();let n=2;const t=calc(curOrder()).total;
    const s=openSheet({title:'Betrag aufteilen',cls:'small',body:()=>{const each=Math.ceil(t*100/n)/100;return `<div class="split"><span class="step gr"><button type="button" data-s="-1" aria-label="weniger">${ico('minus')}</button><b>${n}</b><button type="button" data-s="1" aria-label="mehr">${ico('plus')}</button></span><span>Personen</span>
      <div class="big"><span>je Person</span><b>${eur(each)}</b></div><p class="dim">Gesamt ${eur(t)}</p></div>`;}});
    s.w.addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(b){n=clamp(n+ +b.dataset.s,2,30);s.render();}});
  },
  freeAmount(){
    pad({title:'Freier Betrag',ok:'In den Bon',money:true,field:'Bezeichnung',ph:'Sonstiges'}).then(r=>{
      if(!r||!(r.n>0))return;const id=rid();hideLast();
      editOrder(v=>{v.x[id]={name:r.text||'Sonstiges',price:r2(r.n)};bump(v,'x:'+id,1);});beep('tap');
    });
  },
  lineQty(_,a){
    const v=curOrder(),x=a.slice(2),n=a[0]==='i'?(itemById(x)||{}).name:a[0]==='x'?(v.x[x]||{}).name:'Pfand zurück';
    pad({title:n||'Menge',ok:'Übernehmen',start:qtyOf(v,a)}).then(r=>{if(r)setLine(a,Math.min(999,Math.round(r.n||0)));});
  },
  itemQuick(_,a){
    const i=itemById(a);if(!i)return;
    const s=openSheet({title:i.name,cls:'small',body:()=>`<div class="chips big">${[2,3,4,5,6,10].map(n=>`<button type="button" class="chip" data-n="${n}">+${n}</button>`).join('')}</div>
      <div class="menu"><button type="button" data-m="qty">${ico('calculator')}Menge eingeben</button>
      <button type="button" data-m="out">${ico('ban')}${i.out?'Wieder verfügbar':'Ausverkauft'}</button>
      <button type="button" data-m="edit">${ico('pencil')}Artikel bearbeiten</button></div>`});
    s.w.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const m=b.dataset.m;
      if(b.dataset.n){hideLast();addLine('i:'+a,+b.dataset.n);beep('tap');s.close();}
      else if(m){s.close();if(m==='qty')ACT.lineQty(null,'i:'+a);if(m==='out')patchRec('item',a,{out:!i.out});if(m==='edit')editItem(a);}});
  },
  undoLast(){if(!last)return;undoBook(last.id,last.snap);haptic(20);beep('undo');toast('Buchung zurückgenommen');},
  receiptLast(){if(last)receiptSheet(last.id);},
  checkout(){
    const c=calc(curOrder());if(!c.any)return;
    if(c.total>.004&&(prefs.change||Doc.cfg('card',false)))paySheet();else finish({});
  }
});
function patchRec(ty,id,p){const v=Doc.get(ty+':'+id);if(v)Doc.write(ty+':'+id,{...v,...p});}

function finish(o){
  const paper=$('#bon .paper'),ghost=paper&&!calm()&&paper.offsetWidth?paper.cloneNode(true):null,box=ghost&&paper.getBoundingClientRect();
  const b=book(o);if(!b)return;
  haptic([12,45,20]);beep('pay');
  if(ghost){                                // Bon abreißen
    ghost.classList.add('torn');Object.assign(ghost.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'});
    document.body.append(ghost);
    ghost.animate([{transform:'none',opacity:1},{transform:'translateY(14px) rotate(-1.5deg)',opacity:1,offset:.25},{transform:'translate(26%,-42%) rotate(9deg)',opacity:1,offset:.7},{transform:'translate(44%,-74%) rotate(14deg)',opacity:0}],{duration:620,easing:'cubic-bezier(.5,0,.3,1)'}).onfinish=()=>ghost.remove();
  }
  render();
  if(!wide()){
    const open=document.body.classList.contains('bon-open');
    if(!open)toast(`${b.total<0?'Ausgezahlt':'Kassiert'}: ${eur(Math.abs(b.total+b.tip))}${b.change>.004?` · Rückgeld ${eur(b.change)}`:''}${kitOn()?` · Nr. ${bookNo(b)}`:''}`,
      {act:'Rückgängig',ms:6000,cb:()=>{undoBook(b.id,b.snap);beep('undo');}});
  }
}

/* ---------- Ziffernblock ---------- */
const KEYS=['1','2','3','4','5','6','7','8','9',',','0','⌫'];
const padHTML=(money)=>`<div class="pad" data-static>${KEYS.map(k=>`<button type="button" data-key="${k}" ${k===','&&!money?'disabled':''} aria-label="${k==='⌫'?'Löschen':k}">${k==='⌫'?ico('delete'):k}</button>`).join('')}</div>`;
function padKey(s,k,money){
  if(k==='⌫')return s.slice(0,-1);
  if(k===',')return money&&!s.includes(',')?(s||'0')+',':s;
  if(money&&/,\d\d$/.test(s))return s;
  return s.replace(/,/g,'').length>=6?s:(s==='0'?'':s)+k;
}
function pad({title,ok,money,field,ph,start}){
  return new Promise(res=>{
    let s='',text='',r=null;
    const sh=openSheet({title,cls:'small',onClose:()=>res(r),body:()=>`<div class="disp${s?'':' ph'}">${s||(start??'0')}${money?' €':''}</div>
      ${field?`<label class="fld"><span>${field}</span><input class="in" data-t value="${esc(text)}" placeholder="${ph}" maxlength="40" autocomplete="off"></label>`:''}
      ${padHTML(money)}<button type="button" class="btn main wide" data-go>${ok}</button>`});
    const key=k=>{s=padKey(s,k,money);sh.render();haptic(8);},go=()=>{r={n:s?parseNum(s):start,text};sh.close();};
    sh.w.addEventListener('input',e=>{if('t' in e.target.dataset)text=e.target.value.trim();});
    sh.w.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.key)key(b.dataset.key);else if('go' in b.dataset)go();});
    sh.w.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();return go();}if(e.target.matches('input'))return;typed(e,key);});
  });
}
function typed(e,key){
  if(/^[0-9]$/.test(e.key))key(e.key);else if(e.key===','||e.key==='.')key(',');else if(e.key==='Backspace')key('⌫');else return;
  e.preventDefault();
}

/* ---------- Kassieren ---------- */
function noteSuggest(t){
  const o=[];const add=v=>{if(v>t+.004&&!o.includes(v)&&o.length<4)o.push(v);};
  add(Math.ceil(t/5)*5);add(Math.ceil(t/10)*10);[5,10,20,50,100].forEach(add);
  return o.sort((a,b)=>a-b);
}
function paySheet(){
  const id=cur,card=Doc.cfg('card',false);let s='',given=null,pay='bar',tip=0;
  Sync.paying=true;Sync.hello();
  const tot=()=>calc(orderOf(id)||EMPTY).total;
  const sh=openSheet({id:'pay',title:'Kassieren',cls:'pay',onClose:()=>{Sync.paying=false;Sync.hello();},body:()=>{
    const t=tot(),due=r2(t+tip),ch=given===null?null:r2(given-due),miss=ch!==null&&ch<-.004,tipOn=Doc.cfg('tip',true);
    return `<div class="pay-l">
      <div class="pay-t"><span>${esc(orderName((orderOf(id)||EMPTY).m))}</span><roll-num v="${eur(due)}"></roll-num>${tip?`<small>inkl. ${eur(tip)} Trinkgeld <button type="button" class="lnk" data-tip0>Entfernen</button></small>`:''}</div>
      ${card?`<div class="seg"><button type="button" class="${pay==='bar'?'on':''}" data-pay="bar">${ico('banknote')}Bar</button><button type="button" class="${pay==='karte'?'on':''}" data-pay="karte">${ico('credit-card')}Karte</button></div>`:''}
      ${pay==='bar'&&prefs.change?`<div class="notes"><button type="button" class="chip${given===due?' on':''}" data-g="exact">Passend</button>${noteSuggest(due).map(v=>`<button type="button" class="chip${given===v?' on':''}" data-g="${v}">${v} €</button>`).join('')}</div>
      <div class="chg${miss?' miss':''}${ch===null?' none':''}"><span>${miss?'Es fehlen':'Rückgeld'}</span><roll-num v="${ch===null?'0,00 €':eur(Math.abs(ch))}"></roll-num>
        ${ch>.004?`<div class="parts">${changeParts(ch).map(([q,d])=>`<span class="${d>=500?'nt':'cn'}">${q>1?q+'× ':''}${denomName(d)}</span>`).join('')}</div>`:''}</div>`:''}
      ${tipOn?`<div class="tips"><span class="dim">Trinkgeld</span>${pay==='bar'&&ch>.004?`<button type="button" class="chip" data-keep>Stimmt so</button>`:''}${[.5,1,2].map(v=>`<button type="button" class="chip" data-tip="${v}">+${eur(v)}</button>`).join('')}</div>`:''}
    </div>
    <div class="pay-r">${pay==='bar'&&prefs.change?`<div class="disp${s?'':' ph'}"><small>Gegeben</small>${given===null?'0 €':s?s+' €':eur(given)}</div>${padHTML(true)}`:''}
      <button type="button" class="btn pay wide" data-go ${miss||!orderOf(id)?'disabled':''}>${ico('check')}${pay==='karte'?'Karte bezahlt':'Kassieren'}</button></div>`;}});
  const set=v=>{given=v;haptic(8);sh.render();};
  const key=k=>{s=padKey(s,k,true);set(s?parseNum(s):null);};
  const go=()=>{if(cur!==id||!orderOf(id))return sh.close();if(given!==null&&given<r2(tot()+tip)-.004&&pay==='bar')return;sh.close();document.body.classList.remove('bon-open');finish({pay,given:pay==='bar'?given:null,tip});};
  sh.w.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;const d=b.dataset;
    if(d.key)key(d.key);
    else if(d.g){s='';set(d.g==='exact'?r2(tot()+tip):+d.g);}
    else if(d.pay){pay=d.pay;sh.render();}
    else if('keep' in d){tip=r2(given-tot());sh.render();}
    else if(d.tip){const ex=given!==null&&given===r2(tot()+tip);tip=r2(tip+ +d.tip);if(ex)given=r2(tot()+tip);sh.render();}
    else if('tip0' in d){tip=0;sh.render();}
    else if('go' in d)go();
  });
  sh.w.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();return go();}typed(e,key);});
}
