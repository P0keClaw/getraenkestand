'use strict';
/* Speicher: Datensätze {k,t,v}, auf allen Geräten gleich zusammenführbar.
   k = Typ:ID, t = Zeitstempel (HLC), v = Inhalt oder null (gelöscht) */

const INST=rid(6);                       // je offenem Fenster
let hlMs=0,hlC=0;
const stamp=(ms,c)=>ms.toString(36).padStart(9,'0')+c.toString(36).padStart(3,'0')+INST;
function tick(){
  const n=Date.now();
  if(n>hlMs){hlMs=n;hlC=0;}else if(++hlC>46655){hlMs++;hlC=0;}
  return stamp(hlMs,hlC);
}
const T_OK=/^[0-9a-z]{18}$/,K_OK=/^(cfg|cat|item|o|b|k|m|z):[\w-]{1,40}$/,L_OK=/^[irx]:[\w-]{1,40}$/;
const tMs=t=>parseInt(t.slice(0,9),36);
function seen(t){
  const ms=tMs(t),c=parseInt(t.slice(9,12),36);
  if(ms>hlMs||(ms===hlMs&&c>hlC)){hlMs=ms;hlC=c;}
}

/* ---------- Prüfung fremder Daten ---------- */
const S=(v,n=60)=>v==null?'':String(v).slice(0,n);
const N=(v,d=0)=>v!==null&&v!==''&&Number.isFinite(+v)?+v:d;
const ID=v=>/^[\w-]{1,40}$/.test(v)?String(v):'';
const H=v=>T_OK.test(v)?v:'';
const A=(v,n)=>Array.isArray(v)?v.slice(0,n):[];
const cDisc=d=>d&&typeof d==='object'?{type:d.type==='abs'?'abs':'pct',val:Math.max(0,N(d.val)),free:!!d.free}:null;
const CLEAN={
  cfg:(v,id)=>id==='reset'?{h:H(v.h)}:{v:typeof v.v==='boolean'?v.v:S(v.v,60)},
  cat:v=>({name:S(v.name,40),emoji:S(v.emoji,16),dep:Math.max(0,N(v.dep)),kit:v.kit!==false,pos:N(v.pos)}),
  item:v=>({name:S(v.name,40),emoji:S(v.emoji,16),price:Math.max(0,N(v.price)),hp:v.hp==null||v.hp===''?null:Math.max(0,N(v.hp)),
    pfand:!!v.pfand,cat:ID(v.cat),pos:N(v.pos),out:!!v.out,stock:v.stock&&H(v.stock.h)?{n:N(v.stock.n),h:v.stock.h}:null}),
  o:v=>{
    const m=v.m||{},c={},x={};
    for(const l of Object.keys(v.c||{}).slice(0,300)){
      if(!L_OK.test(l))continue;c[l]={};
      for(const i of Object.keys(v.c[l]).slice(0,60)){const e=v.c[l][i];if(/^[0-9a-z]{6}$/.test(i)&&Array.isArray(e))c[l][i]=[Math.trunc(N(e[0])),Math.trunc(N(e[1]))];}
    }
    for(const i of Object.keys(v.x||{}).slice(0,100))if(ID(i))x[i]={name:S(v.x[i].name,40),price:N(v.x[i].price)};
    return{m:{n:Math.trunc(N(m.n,1)),label:S(m.label,30),by:S(m.by,24),dev:ID(m.dev),col:Math.abs(N(m.col)|0),at:N(m.at),note:S(m.note,120),disc:cDisc(m.disc),nopf:!!m.nopf,t:H(m.t)||'0'.repeat(18)},c,x};
  },
  b:v=>v.gone?{gone:true,h:H(v.h)}:{
    n:Math.trunc(N(v.n)),h:H(v.h),at:N(v.at),by:S(v.by,24),dev:ID(v.dev),col:Math.abs(N(v.col)|0),label:S(v.label,30),note:S(v.note,120),
    lines:A(v.lines,300).map(l=>({i:ID(l.i),name:S(l.name,40),emoji:S(l.emoji,16),q:N(l.q),p:N(l.p),cid:ID(l.cid),cat:S(l.cat,40),pf:!!l.pf})),
    rets:A(v.rets,60).map(l=>({cid:ID(l.cid),cat:S(l.cat,40),q:N(l.q),p:N(l.p)})),
    goods:N(v.goods),disc:N(v.disc),free:!!v.free,depN:N(v.depN),depC:N(v.depC),depR:N(v.depR),total:N(v.total),tip:N(v.tip),
    pay:v.pay==='karte'?'karte':'bar',given:v.given==null?null:N(v.given),change:v.change==null?null:N(v.change),
    void:v.void&&H(v.void.h)?{by:S(v.void.by,24),at:N(v.void.at),h:v.void.h}:null},
  k:v=>({done:!!v.done,by:S(v.by,24),at:N(v.at),h:H(v.h)}),
  m:v=>v.gone?{gone:true,h:H(v.h)}:({type:['in','out','float'].includes(v.type)?v.type:'in',amount:Math.max(0,N(v.amount)),note:S(v.note,60),by:S(v.by,24),at:N(v.at),h:H(v.h)}),
  z:v=>({expected:N(v.expected),counted:N(v.counted),diff:N(v.diff),note:S(v.note,120),by:S(v.by,24),at:N(v.at),h:H(v.h),
    counts:Object.fromEntries(Object.entries(v.counts||{}).filter(([k])=>/^\d{1,5}$/.test(k)).map(([k,q])=>[k,N(q)]))})
};
function cleanRec(r){
  if(!r||typeof r.k!=='string'||!K_OK.test(r.k)||!T_OK.test(r.t)||tMs(r.t)>Date.now()+3e11)return null;
  if(r.v===null||r.v===undefined)return{k:r.k,t:r.t,v:null};
  if(typeof r.v!=='object')return null;
  const [ty,id]=r.k.split(':');
  try{return{k:r.k,t:r.t,v:CLEAN[ty](r.v,id)};}catch(e){return null;}
}

/* ---------- Dokument ---------- */
const DATED={b:1,k:1,m:1,z:1};            // von "Buchungen löschen" betroffen
const Doc={
  recs:new Map(),buckets:new Uint32Array(256),ws:null,_c:{},_subs:[],_dirty:new Set(),
  on(fn){this._subs.push(fn);},
  get(k){const r=this.recs.get(k);return r?r.v:undefined;},
  cfg(k,d){const v=this.get('cfg:'+k);return v?v.v:d;},
  /* zwischengespeicherte Liste je Typ */
  list(ty){
    if(!this._c[ty]){
      const p=ty+':',a=[];
      for(const [k,r] of this.recs)if(r.v&&k.startsWith(p)&&!r.v.gone)a.push({id:k.slice(p.length),...r.v});
      if(ty==='cat'||ty==='item')a.sort((x,y)=>x.pos-y.pos||(x.id<y.id?-1:1));
      if(DATED[ty])a.sort((x,y)=>x.h<y.h?1:-1);
      if(ty==='o')a.sort((x,y)=>x.m.at-y.m.at||(x.id<y.id?-1:1));
      this._c[ty]=a;
    }
    return this._c[ty];
  },
  write(k,v){this.apply([{k,t:tick(),v}],{local:true});},
  writeAll(list){this.apply(list.map(([k,v])=>({k,t:tick(),v})),{local:true});},
  /* übernimmt Datensätze, meldet geänderte Schlüssel */
  apply(recs,from){
    const ch=new Set();
    for(const raw of recs){
      const r=cleanRec(raw);if(!r)continue;
      seen(r.t);this._one(r,ch);
    }
    if(!ch.size)return ch;
    for(const k of ch){this._dirty.add(k);this._c[k.slice(0,k.indexOf(':'))]=null;}
    DB.schedule();
    this._subs.forEach(f=>f(ch,from));
    return ch;
  },
  _one(r,ch){
    const i=r.k.indexOf(':'),ty=r.k.slice(0,i),id=r.k.slice(i+1),old=this.recs.get(r.k);
    const reset=this.get('cfg:reset');
    if(DATED[ty]&&(!r.v||!r.v.h||reset&&r.v.h<=reset.h))return;
    if(ty==='o'){
      if(this.recs.has('b:'+id))return;
      if(old){
        if(!old.v)return;
        if(r.v){const m=mergeOrder(old,r);if(orderVer(m)===orderVer(old))return;r=m;}
      }
    }else if(old&&old.t>=r.t)return;
    this._set(r);ch.add(r.k);
    if(ty==='b'&&this.recs.has('o:'+id)){this._drop('o:'+id);ch.add('o:'+id);}
    if(r.k==='cfg:reset')for(const [k,x] of [...this.recs])
      if(DATED[k.slice(0,k.indexOf(':'))]&&(!x.v||x.v.h<=r.v.h)){this._drop(k);ch.add(k);}
  },
  _set(r){this._mix(this.recs.get(r.k));this.recs.set(r.k,r);this._mix(r);},
  _drop(k){this._mix(this.recs.get(k));this.recs.delete(k);},
  _mix(r){if(r)this.buckets[fnv(r.k)&255]^=fnv(r.k+'|'+recVer(r));},
  root(){let h=2166136261;for(const b of this.buckets)h=Math.imul(h^b,16777619)^(h>>>13);return(h>>>0).toString(36);},
  clear(){this.recs=new Map();this.buckets=new Uint32Array(256);this._c={};this._dirty=new Set();}
};
function fnv(s){
  let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
  h^=h>>>16;h=Math.imul(h,2246822507);h^=h>>>13;return h>>>0;
}
const recVer=r=>r.k[0]!=='o'?r.t:r.v?orderVer(r):'zu';
function orderVer(r){
  const a=[];for(const l in r.v.c)for(const i in r.v.c[l])a.push(l+i+r.v.c[l][i][1]);
  return r.v.m.t+a.sort().join();
}
/* Bon zusammenführen: Kopf nach Zeit, Mengen je Fenster einzeln */
function mergeOrder(a,b){
  const c={};
  for(const s of [a.v.c,b.v.c])for(const l in s){c[l]=c[l]||{};for(const i in s[l])if(!c[l][i]||c[l][i][1]<s[l][i][1])c[l][i]=s[l][i];}
  return{k:a.k,t:a.t>b.t?a.t:b.t,v:{m:a.v.m.t>=b.v.m.t?a.v.m:b.v.m,c,x:{...a.v.x,...b.v.x}}};
}

/* ---------- IndexedDB ---------- */
const DB={
  db:null,tm:0,
  open(){
    return new Promise((ok,no)=>{
      let rq;try{rq=indexedDB.open('gstand',1);}catch(e){return no(e);}
      rq.onupgradeneeded=()=>{rq.result.createObjectStore('ws',{keyPath:'id'});rq.result.createObjectStore('recs',{keyPath:['w','k']});};
      rq.onsuccess=()=>{this.db=rq.result;ok();};rq.onerror=()=>no(rq.error);
    });
  },
  tx(store,mode,fn){
    if(!this.db)return Promise.resolve(null);
    return new Promise((ok,no)=>{
      const t=this.db.transaction(store,mode),r=fn(t.objectStore(store));
      t.oncomplete=()=>ok(r&&'result' in r?r.result:undefined);t.onerror=t.onabort=()=>no(t.error);
    });
  },
  range:w=>IDBKeyRange.bound([w],[w,[]]),
  schedule(){if(!this.tm)this.tm=setTimeout(()=>this.flush(),40);},
  async flush(){
    clearTimeout(this.tm);this.tm=0;
    if(!Doc.ws||!Doc._dirty.size)return;
    const w=Doc.ws.id,keys=[...Doc._dirty];Doc._dirty.clear();
    try{await this.tx('recs','readwrite',s=>{for(const k of keys){const r=Doc.recs.get(k);if(r)s.put({w,...r});else s.delete([w,k]);}});}
    catch(e){if(Doc.ws&&Doc.ws.id===w)keys.forEach(k=>Doc._dirty.add(k));toast('Speichern fehlgeschlagen',{ms:5000});}
  },
  listWs(){return this.tx('ws','readonly',s=>s.getAll()).then(a=>a||[]);},
  saveWs(w){return this.tx('ws','readwrite',s=>s.put(w));},
  async delWs(id){await this.tx('ws','readwrite',s=>s.delete(id));await this.tx('recs','readwrite',s=>s.delete(this.range(id)));}
};
addEventListener('pagehide',()=>DB.flush());
document.addEventListener('visibilitychange',()=>{if(document.hidden)DB.flush();});

/* ---------- Veranstaltungen ---------- */
async function loadWs(ws){
  if(Doc.ws&&Doc.ws.id===ws.id){Doc.ws=ws;return;}
  let rows,n=0;
  do{await DB.flush();rows=await DB.tx('recs','readonly',s=>s.getAll(DB.range(ws.id)))||[];}while(Doc._dirty.size&&++n<3);
  Doc.clear();Doc.ws=ws;   // erst laden, dann in einem Schritt tauschen
  for(const {k,t,v} of rows){Doc._set({k,t,v});seen(t);}
  ls.set('gstand_ws',ws.id);
}
async function createWs(name,pairs,extra={}){
  const ws={id:rid(12),name,created:Date.now(),code:null,...extra};
  await DB.saveWs(ws);
  if(pairs){
    const rows=pairs.map(([k,v,t])=>cleanRec({k,t:t||tick(),v})).filter(Boolean);
    await DB.tx('recs','readwrite',s=>{rows.forEach(r=>s.put({w:ws.id,...r}));});
    if(!DB.db){Doc.clear();Doc.ws=ws;rows.forEach(r=>Doc._set(r));}
  }
  return ws;
}
function samplePairs(name){
  const g=rid(),e=rid();
  const it=[['Bier',3,1,'🍺',g],['Softdrink',2,1,'🥤',g],['Wasser',1.5,1,'💧',g],['Schnaps',2,0,'🥃',g],['Bratwurst',3.5,0,'🌭',e],['Pommes',3,1,'🍟',e]];
  return[['cfg:name',{v:name}],
    ['cat:'+g,{name:'Getränke',emoji:'🍺',dep:1,kit:false,pos:1000}],['cat:'+e,{name:'Essen',emoji:'🍔',dep:1,kit:true,pos:2000}],
    ...it.map(([n,p,pf,em,c],i)=>['item:'+rid(),{name:n,price:p,pfand:!!pf,emoji:em,cat:c,pos:(i+1)*1000}])];
}
/* Stand aus älterer Fassung oder deren Sicherungsdatei */
function legacyPairs(s,name){
  const dep=isFinite(s.deposit)?+s.deposit:1,out=[['cfg:name',{v:name}]];
  let cats=(Array.isArray(s.cats)?s.cats:[]).filter(c=>c&&typeof c==='object');
  if(!cats.length)cats=[{id:rid(),name:'Getränke',emoji:'🍺',deposit:dep}];
  const cid={},byName={};
  cats.forEach((c,i)=>{const id=ID(c.id)||rid();cid[c.id]=id;byName[c.name]=id;
    out.push(['cat:'+id,{name:c.name,emoji:c.emoji,dep:isFinite(c.deposit)?c.deposit:dep,kit:true,pos:(i+1)*1000}]);});
  const first=cid[cats[0].id],iByName={};
  (s.drinks||[]).filter(d=>d&&typeof d==='object').forEach((d,i)=>{const id=ID(d.id)||rid();iByName[d.name]=id;
    out.push(['item:'+id,{name:d.name,price:d.price,pfand:d.pfand!==false,emoji:d.emoji,cat:cid[d.cat]||first,pos:(i+1)*1000}]);});
  [...(s.history||[])].filter(x=>x&&typeof x==='object').sort((a,b)=>a.t-b.t).forEach((x,i)=>{
    const h=stamp(Math.max(1,Math.trunc(N(x.t,Date.now()))),i%46656),pf=N(x.depCount);
    const lines=(x.lines||[]).map(l=>({i:iByName[l.name]||'',name:l.name,q:l.qty,p:l.price,cid:byName[l.cat]||'',cat:l.cat||'',pf:false}));
    const rets=(x.retLines||[]).map(l=>({cid:byName[l.cat]||'',cat:l.cat,q:l.qty,p:l.dep}));
    if(!rets.length&&x.ret)rets.push({cid:'',cat:'Pfand',q:x.ret,p:r2(N(x.depRet)/x.ret)});
    out.push(['b:'+(ID(x.hid)||rid()),{n:i+1,h,at:N(x.t),by:'',dev:'',col:0,lines,rets,goods:x.drinksSum,disc:0,
      depN:x.depNew,depC:pf,depR:x.depRet,total:x.total,tip:0,pay:'bar',given:x.given,change:x.change},h]);
  });
  return out;
}
function legacyPrefs(ui){
  if(!ui)return;
  const m={theme:ui.theme,haptic:ui.haptic,sound:ui.sound,change:ui.change,wake:ui.wake,cols:ui.cols};
  if(isFinite(ui.tile))m.tile=Math.max(120,ui.tile-20);
  Object.keys(m).forEach(k=>{if(m[k]!==undefined)prefs[k]=m[k];});
  ls.set('gstand_prefs',prefs);applyPrefs();
}
async function bootStore(){
  try{await DB.open();}catch(e){DB.db=null;setTimeout(()=>toast('Kein Speicherzugriff. Daten gehen beim Schließen verloren.',{ms:9000}),600);}
  const all=await DB.listWs();
  let ws=all.find(w=>w.id===ls.get('gstand_ws'))||all.sort((a,b)=>b.created-a.created)[0];
  if(!ws){
    const old=ls.get('gstand_v3')||ls.get('gstand_v2');
    if(old&&Array.isArray(old.drinks)){legacyPrefs(old.ui);ws=await createWs('Mein Stand',legacyPairs(old,'Mein Stand'));}
    else ws=await createWs('Mein Stand',samplePairs('Mein Stand'));
    if(!DB.db)return;
  }
  await loadWs(ws);
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
}
