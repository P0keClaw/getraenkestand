'use strict';
/* Angebot: Kategorien, Artikel, Preise, Bestand */
VIEWS.angebot=()=>{
  const cs=cats(),is=items();
  return `<div class="page"><header class="pg-h"><h1>Angebot</h1><button type="button" class="btn main sm" data-act="editItem">${ico('plus')}Artikel</button></header>
    <section class="card tight"><div class="row between"><div><b>Aktionspreise</b><small class="dim">Zweiter Preis je Artikel, z. B. Happy Hour</small></div>
      <input type="checkbox" class="sw" data-in="cfgBool" data-a="happy" ${happy()?'checked':''} aria-label="Aktionspreise"></div></section>
    <div class="h-row"><h2>Kategorien</h2><button type="button" class="btn sm" data-act="editCat">${ico('plus')}Kategorie</button></div>
    <div class="sort" data-sort="cat">${cs.map(c=>`<div class="sr" data-k="${c.id}" style="--c:${catVar(c.id)}">${grip(c.name)}<button type="button" class="sr-b" data-act="editCat" data-a="${c.id}"><span class="sr-e">${esc(c.emoji)||'<i class="dot"></i>'}</span>
      <span class="sr-n">${esc(c.name)}<small>${c.dep?`Pfand ${eur(c.dep)}`:'kein Pfand'} · ${plural(is.filter(i=>i.cat===c.id).length,'Artikel','Artikel')}</small></span>${ico('chevron-right')}</button></div>`).join('')}</div>
    <div class="h-row"><h2>Artikel</h2>${is.length>1?`<button type="button" class="btn sm" data-act="sortPop">${ico('crown')}Nach Beliebtheit</button>`:''}</div>
    <div class="sort" data-sort="item">${is.map(i=>{const l=stockLeft(i);return `<div class="sr${i.out?' off':''}" data-k="${i.id}" style="--c:${catVar(i.cat)}">${grip(i.name)}<button type="button" class="sr-b" data-act="editItem" data-a="${i.id}"><span class="sr-e">${esc(i.emoji)||'<i class="dot"></i>'}</span>
      <span class="sr-n">${esc(i.name)}<small>${esc((catById(i.cat)||{}).name||'Ohne Kategorie')}${i.pfand&&depOf(i)?' · Pfand':''}${l!==null?` · Bestand ${l}`:''}${i.out?' · ausverkauft':''}</small></span><span class="sr-p">${eur(i.price)}${i.hp!=null?`<small>Aktion ${eur(i.hp)}</small>`:''}</span></button></div>`;}).join('')}</div>
    ${is.length?'':'<div class="empty"><p>Noch keine Artikel.</p></div>'}</div>`;
};
const grip=n=>`<button type="button" class="grip" data-grip aria-label="${esc(n)} verschieben, Pfeiltasten hoch und runter">${ico('grip-vertical')}</button>`;

/* ---------- Bearbeiten ---------- */
const swRow=(n,l,on,s='')=>`<label class="row between"><span><b>${l}</b>${s?`<small class="dim">${s}</small>`:''}</span><input type="checkbox" class="sw" name="${n}" ${on?'checked':''}></label>`;
const emBtn=e=>`<button type="button" class="em-b" data-em aria-label="Symbol wählen">${e?esc(e):ico('plus')}</button>`;
function bindEmoji(s,get,set){s.w.addEventListener('click',e=>{const b=e.target.closest('[data-em]');if(b)pickEmoji(v=>{set(v);b.innerHTML=v?esc(v):ico('plus');});});}

function editItem(id){
  const i=id?itemById(id):null;if(id&&!i)return;
  const cs=cats();if(!cs.length){editCat();return;}
  let em=i?i.emoji:'';const left=i?stockLeft(i):null;
  const c0=i?i.cat:prefs.filter!=='all'&&catById(prefs.filter)?prefs.filter:cs[0].id;
  const s=openSheet({title:i?'Artikel bearbeiten':'Neuer Artikel',body:()=>`<form data-static class="form">
    <div class="f-em">${emBtn(em)}<label class="fld"><span>Name</span><input class="in" name="name" value="${esc(i?i.name:'')}" maxlength="40" required autocomplete="off"></label></div>
    <div class="grid2"><label class="fld"><span>Preis in Euro</span><input class="in" name="price" inputmode="decimal" value="${i?numIn(i.price):''}" required autocomplete="off"></label>
      <label class="fld"><span>Aktionspreis</span><input class="in" name="hp" inputmode="decimal" value="${i?numIn(i.hp):''}" placeholder="keiner" autocomplete="off"></label>
      <label class="fld"><span>Kategorie</span><select class="in" name="cat">${cs.map(c=>`<option value="${c.id}" ${c.id===c0?'selected':''}>${esc((c.emoji?c.emoji+' ':'')+c.name)}</option>`).join('')}</select></label>
      <label class="fld"><span>Bestand</span><input class="in" name="stock" inputmode="numeric" value="${left===null?'':left}" placeholder="nicht zählen" autocomplete="off"></label></div>
    ${swRow('pfand','Pfand',i?i.pfand:true,'Betrag kommt aus der Kategorie')}${i?swRow('out','Ausverkauft',i.out):''}
    <div class="row2">${i?`<button type="button" class="btn danger" data-del>${ico('trash-2')}Löschen</button><button type="button" class="btn" data-dup>${ico('copy')}Kopie</button>`:''}<button class="btn main">Speichern</button></div></form>`});
  bindEmoji(s,()=>em,v=>em=v);
  const f=$('form',s.w);if(!i)f.elements.name.focus();
  f.onsubmit=e=>{
    e.preventDefault();const x=f.elements,p=parseNum(x.price.value),hp=x.hp.value.trim()===''?null:parseNum(x.hp.value),st=x.stock.value.trim();
    if(!x.name.value.trim()||!(p>=0)||(hp!==null&&!(hp>=0))){toast('Name und Preis prüfen');return;}
    if(st!==''&&!(parseNum(st)>=0)){toast('Bestand prüfen');return;}
    const open=i?Doc.list('o').reduce((n,o)=>n+qtyOf(o,'i:'+i.id),0):0;
    const stock=st===''?null:i&&i.stock&&parseNum(st)===left?i.stock:{n:parseNum(st)+open,h:tick()};
    const now=i?Doc.get('item:'+i.id)||i:null;
    Doc.write('item:'+(i?i.id:rid()),{name:x.name.value.trim(),emoji:em,price:r2(p),hp:hp===null?null:r2(hp),cat:x.cat.value,pfand:x.pfand.checked,out:x.out?x.out.checked:false,stock,pos:now?now.pos:nextPos(items())});
    s.close();
  };
  if(i){
    $('[data-del]',s.w).onclick=()=>{const v=Doc.get('item:'+i.id);s.close();Doc.write('item:'+i.id,null);toast(`${i.name} gelöscht`,{act:'Rückgängig',ms:5000,cb:()=>Doc.write('item:'+i.id,v)});};
    $('[data-dup]',s.w).onclick=()=>{s.close();const n=rid(),l=items(),k=l.findIndex(x=>x.id===i.id),nx=l[k+1];
      Doc.write('item:'+n,{...Doc.get('item:'+i.id),name:i.name.slice(0,34)+' Kopie',stock:null,pos:nx?(i.pos+nx.pos)/2:i.pos+1000});editItem(n);};
  }
}
function editCat(id){
  const c=id?catById(id):null;let em=c?c.emoji:'';
  const s=openSheet({title:c?'Kategorie bearbeiten':'Neue Kategorie',cls:'small',body:()=>`<form data-static class="form">
    <div class="f-em">${emBtn(em)}<label class="fld"><span>Name</span><input class="in" name="name" value="${esc(c?c.name:'')}" maxlength="40" required autocomplete="off"></label></div>
    <label class="fld"><span>Pfand je Einheit in Euro</span><input class="in" name="dep" inputmode="decimal" value="${c?numIn(c.dep):''}" placeholder="0 = kein Pfand" autocomplete="off"></label>
    ${swRow('kit','In Ausgabe zeigen',c?c.kit:true)}
    <div class="row2">${c?`<button type="button" class="btn danger" data-del>${ico('trash-2')}Löschen</button>`:''}<button class="btn main">Speichern</button></div></form>`});
  bindEmoji(s,()=>em,v=>em=v);
  const f=$('form',s.w);if(!c)f.elements.name.focus();
  f.onsubmit=e=>{
    e.preventDefault();const x=f.elements,d=x.dep.value.trim()===''?0:parseNum(x.dep.value);
    if(!x.name.value.trim()||!(d>=0)){toast('Name und Pfand prüfen');return;}
    const now=c?Doc.get('cat:'+c.id)||c:null;
    Doc.write('cat:'+(c?c.id:rid()),{name:x.name.value.trim(),emoji:em,dep:r2(d),kit:x.kit.checked,pos:now?now.pos:nextPos(cats())});s.close();
  };
  if(c)$('[data-del]',s.w).onclick=async()=>{
    const rest=cats().filter(x=>x.id!==c.id),used=items().filter(i=>i.cat===c.id);
    if(!rest.length){toast('Mindestens eine Kategorie nötig');return;}
    if(!await ask({title:`${c.name} löschen?`,text:used.length?`${plural(used.length,'Artikel wird','Artikel werden')} nach ${rest[0].name} verschoben.`:'',ok:'Löschen',danger:true}))return;
    s.close();Doc.writeAll([...used.map(i=>['item:'+i.id,{...Doc.get('item:'+i.id),cat:rest[0].id}]),['cat:'+c.id,null]]);
  };
}
Object.assign(ACT,{
  editItem(_,a){editItem(a);},editCat(_,a){editCat(a);},
  sortPop(){
    const old=items().map(i=>['item:'+i.id,i.pos]),q={};
    bookings().forEach(b=>{if(!b.void)b.lines.forEach(l=>q[l.i]=(q[l.i]||0)+l.q);});
    setPos('item',[...items()].sort((a,b)=>(q[b.id]||0)-(q[a.id]||0)||a.pos-b.pos).map(i=>i.id));
    toast('Nach Verkauf sortiert',{act:'Rückgängig',ms:5000,cb:()=>Doc.writeAll(old.filter(([k])=>Doc.get(k)).map(([k,pos])=>[k,{...Doc.get(k),pos}]))});
  }
});
function setPos(ty,ids){Doc.writeAll(ids.map((id,n)=>[ty+':'+id,{...Doc.get(ty+':'+id),pos:(n+1)*1000}]).filter(([k,v])=>v.pos!==Doc.get(k).pos));}

/* ---------- Sortieren per Ziehen ---------- */
let drag=null;
document.addEventListener('pointerdown',e=>{
  const g=e.target.closest('[data-grip]');if(!g||e.button>0)return;
  const row=g.closest('.sr'),list=row.parentNode;
  e.preventDefault();g.focus({preventScroll:true});g.setPointerCapture(e.pointerId);
  drag={g,row,list,y0:e.clientY,y:e.clientY,s0:$('#view').scrollTop};row.classList.add('drag');haptic(8);
});
function dragMove(){
  if(!drag)return;const {row,list}=drag,v=$('#view');
  const off=()=>drag.y-drag.y0+v.scrollTop-drag.s0;
  row.style.transform=`translateY(${off()}px)`;
  const r=row.getBoundingClientRect(),mid=r.top+r.height/2;
  for(const dir of ['previousElementSibling','nextElementSibling']){
    const o=row[dir];if(!o)continue;const b=o.getBoundingClientRect(),m=b.top+b.height/2;
    if(dir[0]==='p'?mid<m:mid>m){
      const before=row.offsetTop,ob=b.top;
      if(dir[0]==='p')list.insertBefore(row,o);else list.insertBefore(o,row);
      drag.y0+=row.offsetTop-before;row.style.transform=`translateY(${off()}px)`;
      anim(o,[{transform:`translateY(${ob-o.getBoundingClientRect().top}px)`},{transform:'none'}],{duration:160});
      break;
    }
  }
}
document.addEventListener('pointermove',e=>{if(drag){drag.y=e.clientY;dragMove();}});
setInterval(()=>{
  if(!drag)return;const v=$('#view'),b=v.getBoundingClientRect(),d=drag.y<b.top+50?-9:drag.y>b.bottom-50?9:0;
  if(d){v.scrollTop+=d;dragMove();}
},16);
function dragEnd(){
  if(!drag)return;const {row,list}=drag,ty=list.dataset.sort,ids=[...list.children].filter(c=>!c._gone).map(r=>r.dataset.k);
  drag=null;row.classList.remove('drag');anim(row,[{transform:row.style.transform},{transform:'none'}],{duration:160});row.style.transform='';
  $('#view')._html=null;setPos(ty,ids.filter(i=>Doc.get(ty+':'+i)));render();
}
document.addEventListener('pointerup',dragEnd);document.addEventListener('pointercancel',dragEnd);
document.addEventListener('keydown',e=>{
  const g=e.target.closest&&e.target.closest('[data-grip]');if(!g||!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();const row=g.closest('.sr'),ty=row.parentNode.dataset.sort,l=(ty==='cat'?cats():items()).map(x=>x.id),i=l.indexOf(row.dataset.k),j=i+(e.key==='ArrowUp'?-1:1);
  if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];setPos(ty,l);renderNow();$(`[data-k="${row.dataset.k}"] [data-grip]`)?.focus();
});

/* ---------- Symbole ---------- */
const EMOJIS={
  'Getränke':'🍺 🍻 🍷 🥂 🍾 🥃 🍸 🍹 🍶 🧉 🥤 🧃 🧋 ☕ 🫖 🍵 🥛 💧 🧊 🫗',
  'Herzhaft':'🌭 🍔 🍟 🍕 🥨 🥖 🥐 🥪 🌮 🌯 🥙 🧆 🥗 🍲 🍜 🍝 🍛 🍚 🥘 🍳 🥓 🍗 🍖 🥩 🧀 🥟 🍤 🍣 🧅 🌽 🥔 🐟',
  'Süßes & Snacks':'🍦 🍧 🍨 🍩 🍪 🎂 🧁 🥧 🍮 🍬 🍭 🍯 🥜 🍿 🥞 🧇 🍰 🍫 🌰',
  'Obst':'🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥥 🥝 🍅',
  'Sonstiges':'🎪 🎟 🎫 🎁 🛍 🧢 👕 📕 🕯 🌸 🎈 🃏 🎯 🧺 🔥 ⭐ ❤️ 💶 🧾 🛒 ♻️ 🍽️'
};
function pickEmoji(cb){
  const s=openSheet({title:'Symbol',body:()=>`<button type="button" class="btn wide" data-e="">Kein Symbol</button>${Object.keys(EMOJIS).map(g=>`<h3 class="eg">${esc(g)}</h3><div class="egrid">${EMOJIS[g].split(' ').map(e=>`<button type="button" data-e="${e}">${e}</button>`).join('')}</div>`).join('')}`});
  s.w.addEventListener('click',e=>{const b=e.target.closest('[data-e]');if(b){s.close();cb(b.dataset.e);}});
}
