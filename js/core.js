'use strict';
/* Fachlogik: Bons, Pfand, Buchungen, Auswertung */

/* ---------- Bediener ---------- */
const me={dev:rid(10),name:'',col:Math.floor(Math.random()*8),...ls.get('gstand_me',{})};
const saveMe=()=>ls.set('gstand_me',me);
saveMe();
const myName=()=>me.name||'Kasse';

/* ---------- Angebot ---------- */
const cats=()=>Doc.list('cat');
const items=()=>Doc.list('item');
const catById=id=>cats().find(c=>c.id===id);
const itemById=id=>items().find(i=>i.id===id);
const catIdx=id=>cats().findIndex(c=>c.id===id);
const catVar=id=>{const i=catIdx(id);return i<0?'var(--muted)':`var(--cat${i%8})`;};
const catInk=id=>{const i=catIdx(id);return i<0?'var(--bg)':`var(--ink${i%8})`;};
const happy=()=>!!Doc.cfg('happy',false);
const priceOf=i=>happy()&&i.hp!=null?i.hp:i.price;
const depOf=i=>{if(!i.pfand)return 0;const c=catById(i.cat);return c?c.dep:0;};
const pfandCats=()=>cats().filter(c=>c.dep>0&&items().some(i=>i.pfand&&i.cat===c.id));
const nextPos=l=>l.length?l[l.length-1].pos+1000:1000;

/* Verfügbar: Bestand minus Buchungen und offene Bons seit Eingabe */
function stockLeft(i){
  if(!i.stock)return null;
  let n=i.stock.n;
  for(const b of bookings()){if(b.h<=i.stock.h)break;if(!b.void)for(const l of b.lines)if(l.i===i.id)n-=l.q;}
  for(const o of Doc.list('o'))n-=qtyOf(o,'i:'+i.id);
  return n;
}

/* ---------- Bons ---------- */
let cur=null;
const EMPTY={m:{n:0,label:'',note:'',disc:null,nopf:false},c:{},x:{}};
const curKey=()=>'gstand_cur:'+Doc.ws.id;
function openCur(){cur=ls.get(curKey())||rid(12);if(Doc.recs.has('b:'+cur)||Doc.get('o:'+cur)===null)cur=rid(12);ls.set(curKey(),cur);}
const orderOf=id=>Doc.get('o:'+id)||null;
const curOrder=()=>orderOf(cur)||EMPTY;
function rawQty(v,l){let n=0;const s=v.c[l];if(s)for(const i in s)n+=s[i][0];return n;}
const qtyOf=(v,l)=>Math.max(0,rawQty(v,l));
const isEmptyOrder=v=>!Object.keys(v.c).some(l=>qtyOf(v,l)>0);
const openOrders=()=>Doc.list('o').filter(o=>o.id===cur||!isEmptyOrder(o)||Sync.at(o.id).length);
const orderName=m=>m.label||'Bon '+(m.n||nextNo());
function nextNo(){
  const used=new Set(Doc.list('o').filter(o=>!isEmptyOrder(o)).map(o=>o.m.n));
  let n=1;while(used.has(n))n++;return n;
}
function editOrder(fn,id=cur){
  const old=orderOf(id);
  const v=old?structuredClone(old):{m:{n:nextNo(),label:'',by:me.name,dev:me.dev,col:me.col,at:Date.now(),note:'',disc:null,nopf:false,t:tick()},c:{},x:{}};
  fn(v);Doc.write('o:'+id,v);
}
function bump(v,line,d){
  const l=v.c[line]=v.c[line]||{},sum=rawQty(v,line),own=l[INST]||[0,0];
  const to=Math.max(0,Math.max(0,sum)+d);
  l[INST]=[own[0]+to-sum,own[1]+1];
}
const addLine=(line,d)=>editOrder(v=>bump(v,line,d));
const setLine=(line,q)=>editOrder(v=>bump(v,line,Math.max(0,q)-qtyOf(v,line)));
const setMeta=p=>editOrder(v=>{v.m={...v.m,...p,t:tick()};});
function goOrder(id){
  if(id===cur)return;
  const old=orderOf(cur);
  if(old&&isEmptyOrder(old)&&!Sync.at(cur).length)Doc.write('o:'+cur,null);
  cur=id;ls.set(curKey(),cur);Sync.hello();
}
const newOrder=()=>goOrder(rid(12));
function clearOrder(){
  const v=curOrder();if(isEmptyOrder(v))return null;
  const snap=flatten(v);
  editOrder(o=>{Object.keys(o.c).forEach(l=>bump(o,l,-qtyOf(o,l)));o.m={...o.m,disc:null,note:'',nopf:false,t:tick()};});
  return snap;
}
/* Mengen ohne Fensterbezug, zum Wiederherstellen */
function flatten(v){
  const q={};Object.keys(v.c).forEach(l=>{const n=qtyOf(v,l);if(n)q[l]=n;});
  return{m:{label:v.m.label,note:v.m.note,disc:v.m.disc,nopf:v.m.nopf},q,x:{...v.x}};
}
function restoreOrder(s){
  if(!isEmptyOrder(curOrder()))newOrder();
  editOrder(v=>{v.x={...v.x,...s.x};Object.keys(s.q).forEach(l=>bump(v,l,s.q[l]));v.m={...v.m,...s.m,t:tick()};});
}

/* ---------- Rechnen ---------- */
function calc(v){
  const r={lines:[],rets:[],goods:0,disc:0,depN:0,depC:0,depR:0,retC:0,count:0,total:0};
  const add=(key,q,o)=>{const sum=r2(q*o.price);r.lines.push({key,q,sum,...o});r.goods=r2(r.goods+sum);r.count+=q;};
  for(const i of items()){
    const q=qtyOf(v,'i:'+i.id);if(!q)continue;
    add('i:'+i.id,q,{id:i.id,name:i.name,emoji:i.emoji,price:priceOf(i),cid:i.cat,dep:v.m.nopf?0:depOf(i)});
    const d=v.m.nopf?0:depOf(i);if(d){r.depC+=q;r.depN=r2(r.depN+q*d);}
  }
  for(const id in v.x){const q=qtyOf(v,'x:'+id);if(q)add('x:'+id,q,{id:'',name:v.x[id].name,emoji:'',price:v.x[id].price,cid:'',dep:0});}
  for(const c of cats()){
    const q=qtyOf(v,'r:'+c.id);if(!q)continue;
    r.rets.push({key:'r:'+c.id,q,cid:c.id,cat:c.name,emoji:c.emoji,price:c.dep,sum:r2(q*c.dep)});
    r.depR=r2(r.depR+q*c.dep);r.retC+=q;
  }
  const d=v.m.disc,g=Math.max(0,r.goods);
  if(d)r.disc=r2(Math.min(g,d.type==='abs'?d.val:g*Math.min(100,d.val)/100));
  r.total=r2(r.goods-r.disc+r.depN-r.depR);
  r.any=r.count>0||r.retC>0;
  return r;
}
/* So viele Becher zurück wie neu ausgegeben */
function swapPfand(){
  const need={};calc(curOrder()).lines.forEach(l=>{if(l.dep)need[l.cid]=(need[l.cid]||0)+l.q;});
  editOrder(v=>Object.keys(need).forEach(c=>bump(v,'r:'+c,need[c]-qtyOf(v,'r:'+c))));
}

/* ---------- Buchen ---------- */
const bookings=()=>Doc.list('b');
let last=null;                              // zuletzt hier kassiert
function book({pay='bar',given=null,tip=0}={}){
  const v=curOrder(),c=calc(v);if(!c.any)return null;
  const id=cur,snap=flatten(v),h=tick();
  const b={n:(bookings().reduce((m,x)=>Math.max(m,x.n),0))+1,h,at:Date.now(),by:me.name,dev:me.dev,col:me.col,label:v.m.label,note:v.m.note,
    lines:c.lines.map(l=>({i:l.id,name:l.name,emoji:l.emoji,q:l.q,p:l.price,cid:l.cid,cat:(catById(l.cid)||{}).name||'',pf:l.dep>0})),
    rets:c.rets.map(l=>({cid:l.cid,cat:l.cat,q:l.q,p:l.price})),
    goods:c.goods,disc:c.disc,free:!!(v.m.disc&&v.m.disc.free),depN:c.depN,depC:c.depC,depR:c.depR,total:c.total,tip:r2(tip),pay,
    given,change:given===null?null:r2(given-c.total-tip),void:null};
  Doc.write('b:'+id,b);DB.flush();
  last={id,snap,...b};
  newOrder();
  return last;
}
function undoBook(id,snap){
  const b=Doc.get('b:'+id);if(!b||b.gone)return;
  Doc.write('b:'+id,{gone:true,h:b.h});
  if(last&&last.id===id)last=null;
  restoreOrder(snap);
}
function voidBook(id,on){
  const b=Doc.get('b:'+id);if(!b||b.gone)return;
  Doc.write('b:'+id,{...b,void:on?{by:myName(),at:Date.now(),h:tick()}:null});
}
function againBook(b){
  const s={m:{label:'',note:b.note,disc:null,nopf:false},q:{},x:{}};
  b.lines.forEach(l=>{if(l.i&&itemById(l.i))s.q['i:'+l.i]=(s.q['i:'+l.i]||0)+l.q;else{const x=rid();s.x[x]={name:l.name,price:l.p};s.q['x:'+x]=l.q;}});
  b.rets.forEach(l=>{if(catById(l.cid))s.q['r:'+l.cid]=l.q;});
  restoreOrder(s);
}
/* Doppelte Nummern (offline vergeben) mit Buchstaben unterscheiden */
function bookNo(b){
  const same=bookings().filter(x=>x.n===b.n);if(same.length<2)return String(b.n);
  const i=same.length-1-same.findIndex(x=>x.h===b.h);return b.n+(i>0?String.fromCharCode(97+i):'');
}
const bookText=b=>b.lines.map(l=>`${l.q}× ${l.name}`).concat(b.rets.map(l=>`${l.q}× Pfand zurück`)).join(' · ');

/* ---------- Ausgabe ---------- */
const kitOn=()=>!!Doc.cfg('kit','');
function tickets(){
  const since=Doc.cfg('kit','');if(!since)return[];
  const out=[];
  for(const b of bookings()){
    if(b.h<=since)break;if(b.void)continue;
    const l=b.lines.filter(x=>{const c=catById(x.cid);return c?c.kit:true;});
    if(l.length)out.push({...b,lines:l,k:Doc.get('k:'+b.id)});
  }
  return out;
}
const openTickets=()=>tickets().filter(t=>!t.k||!t.k.done).reverse();
const setDone=(id,done)=>{const b=Doc.get('b:'+id);if(b)Doc.write('k:'+id,{done,by:myName(),at:Date.now(),h:b.h});};

/* ---------- Auswertung ---------- */
/* Tag wechselt um 5 Uhr, damit Abende zusammenbleiben */
const dayKey=t=>{const d=new Date(t-5*36e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const dayName=k=>k===dayKey(Date.now())?'Heute':k===dayKey(Date.now()-864e5)?'Gestern':fDate(new Date(k+'T12:00').getTime());
const daysOf=()=>[...new Set(bookings().map(b=>dayKey(b.at)))].sort().reverse();
function stats(day){
  const s={n:0,goods:0,disc:0,free:0,depN:0,depR:0,depC:0,retC:0,total:0,tip:0,count:0,cash:0,card:0,voids:0,items:{},cats:{},users:{},slots:{}};
  for(const b of bookings()){
    if(day!=='all'&&dayKey(b.at)!==day)continue;
    if(b.void){s.voids++;continue;}
    s.n++;s.goods+=b.goods-b.disc;s.disc+=b.free?0:b.disc;s.free+=b.free?b.disc:0;s.depN+=b.depN;s.depR+=b.depR;s.depC+=b.depC;s.total+=b.total;s.tip+=b.tip;
    s[b.pay==='karte'?'card':'cash']+=b.total+b.tip;
    b.rets.forEach(l=>s.retC+=l.q);
    const f=b.goods>0?(b.goods-b.disc)/b.goods:1;
    b.lines.forEach(l=>{
      const rev=l.q*l.p*f;s.count+=l.q;
      const i=s.items[l.name]=s.items[l.name]||{q:0,rev:0,cid:l.cid};i.q+=l.q;i.rev+=rev;
      const cn=l.cat||'Sonstiges',c=s.cats[cn]=s.cats[cn]||{q:0,rev:0,cid:l.cid};c.q+=l.q;c.rev+=rev;
    });
    const u=s.users[b.by||'Ohne Namen']=s.users[b.by||'Ohne Namen']||{n:0,rev:0};u.n++;u.rev+=b.goods-b.disc;
    const d=new Date(b.at);d.setMinutes(0,0,0);s.slots[+d]=(s.slots[+d]||0)+b.goods-b.disc;
  }
  return s;
}
/* Barbestand seit letztem Abschluss */
function cashState(){
  const z=Doc.list('z')[0],since=z?z.h:'',r={open:z?z.counted:0,sales:0,tip:0,in:0,out:0,moves:[],last:z||null,n:0};
  for(const b of bookings())if(b.pay==='bar'){
    if(b.h>since){r.sales+=b.total;r.tip+=b.tip;r.n++;}
    if(b.void&&b.void.h>since){r.sales-=b.total;r.tip-=b.tip;}
  }
  for(const m of Doc.list('m')){
    if(m.h<=since)break;
    r.moves.push(m);if(m.type==='out')r.out+=m.amount;else r.in+=m.amount;
  }
  ['sales','tip','in','out'].forEach(k=>r[k]=r2(r[k]));
  r.expected=r2(r.open+r.sales+r.tip+r.in-r.out);
  return r;
}
const DENOM=[20000,10000,5000,2000,1000,500,200,100,50,20,10,5,2,1];
const denomName=c=>c>=100?c/100+' €':c+' ct';
function changeParts(n){
  let c=Math.round(n*100);const out=[];
  for(const d of DENOM.slice(2)){const q=Math.floor(c/d);if(q){out.push([q,d]);c-=q*d;}}
  return out;
}
