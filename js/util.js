'use strict';
/* Helfer: DOM, Format, Dialoge, Ton */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const rid=(n=8)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>'0123456789abcdefghijklmnopqrstuvwxyz'[b%36]).join('');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r2=n=>Math.round((n+Number.EPSILON)*100)/100||0;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const nf=new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});
const eur=n=>(r2(n)<0?'−':'')+nf.format(Math.abs(r2(n)))+'\u00a0€';
const numIn=n=>n==null||n===''?'':String(n).replace('.',',');
const parseNum=s=>{s=String(s??'').replace(/[\s€]/g,'').replace('−','-');if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');return s===''?NaN:Number(s);};
const fTime=t=>new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
const fDate=t=>new Date(t).toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit'});
const fFull=t=>new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
const plural=(n,a,b)=>n+' '+(n===1?a:b);

const PREFS={theme:'auto',tile:150,cols:'auto',haptic:true,sound:false,change:true,wake:false,motion:true,filter:'all'};
const ls={
  get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v);}catch(e){return d;}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}},
  del(k){try{localStorage.removeItem(k);}catch(e){}}
};
const prefs={...PREFS,...ls.get('gstand_prefs',{})};
function setPref(k,v){prefs[k]=v;ls.set('gstand_prefs',prefs);applyPrefs();}

/* ---------- Farben ---------- */
const CAT_L=['#e09600','#257de0','#0b9a55','#8a4fd8','#ec4647','#008fa8','#7a8f00','#e2559a'];
const CAT_D=['#d28e05','#338ced','#16a45c','#9887ef','#eb6263','#0a9bb5','#8a9c14','#e24d8b'];
const MEMBER=['#d9480f','#1c7ed6','#7048e8','#2b8a3e','#c2255c','#0b7285','#a05a00','#5f6b2d'];
const isDark=()=>document.documentElement.dataset.theme==='dark';
const lum=h=>[1,3,5].reduce((s,k,i)=>{const v=parseInt(h.substr(k,2),16)/255;return s+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);},0);
const memberCol=i=>MEMBER[(i|0)%MEMBER.length];
function applyPrefs(){
  const R=document.documentElement,t=prefs.theme;
  const dark=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
  R.dataset.theme=dark?'dark':'light';
  R.classList.toggle('calm',!prefs.motion);
  R.style.setProperty('--tile',prefs.tile+'px');
  R.style.setProperty('--gridcols',prefs.cols==='auto'?'repeat(auto-fill,minmax(min(var(--tile),46%),1fr))':`repeat(${prefs.cols},minmax(0,1fr))`);
  (dark?CAT_D:CAT_L).forEach((c,i)=>{R.style.setProperty('--cat'+i,c);R.style.setProperty('--ink'+i,lum(c)>.19?'#0c1310':'#fff');});
  $('meta[name=theme-color]').content=dark?'#0a1f18':'#0d4f3c';
}
const calm=()=>!prefs.motion||matchMedia('(prefers-reduced-motion: reduce)').matches;
function anim(el,kf,o){if(!el||calm()||!el.animate)return null;return el.animate(kf,{duration:260,easing:'cubic-bezier(.2,.8,.2,1)',...o});}

/* ---------- Haptik & Ton ---------- */
function haptic(p){if(prefs.haptic&&navigator.vibrate){try{navigator.vibrate(p||12);}catch(e){}}}
let AC=null;
const TONES={tap:[[1150,0,.05,.09]],pay:[[880,0,.10,.16],[1320,.08,.24,.14]],undo:[[700,0,.09,.10],[440,.07,.14,.09]],
  join:[[660,0,.10,.10],[990,.09,.16,.10]],ticket:[[784,0,.12,.16],[784,.18,.12,.16],[1047,.36,.26,.16]]};
function beep(kind,force){
  if(!prefs.sound&&!force)return;
  try{
    AC=AC||new (window.AudioContext||window.webkitAudioContext)();
    if(AC.state==='suspended')AC.resume();
    const t0=AC.currentTime;
    (TONES[kind]||TONES.tap).forEach(([f,st,dur,vol])=>{
      const o=AC.createOscillator(),g=AC.createGain();
      o.type='triangle';o.frequency.setValueAtTime(f,t0+st);
      o.connect(g);g.connect(AC.destination);
      g.gain.setValueAtTime(.0001,t0+st);
      g.gain.linearRampToValueAtTime(vol,t0+st+.008);
      g.gain.exponentialRampToValueAtTime(.0001,t0+st+dur);
      o.start(t0+st);o.stop(t0+st+dur+.03);
    });
  }catch(e){}
}

/* ---------- DOM abgleichen statt neu bauen ---------- */
function morph(el,html){
  if(!el||el._html===html)return;
  el._html=html;
  const t=document.createElement('template');t.innerHTML=html;
  syncKids(el,t.content);
}
const keyOf=n=>n.nodeType===1&&n.dataset?n.dataset.k:undefined;
function syncKids(a,b){
  const next=new Set();for(const n of b.childNodes){const k=keyOf(n);if(k)next.add(k);}
  const keyed=new Map();
  for(const c of [...a.childNodes]){
    const k=keyOf(c);if(!k||c._gone)continue;
    if(next.has(k))keyed.set(k,c);else dropEl(c);
  }
  let cur=a.firstChild;
  for(const n of [...b.childNodes]){
    while(cur&&cur._gone)cur=cur.nextSibling;
    const k=keyOf(n);let m=null;
    if(k){m=keyed.get(k);keyed.delete(k);}
    else if(cur&&!keyOf(cur)&&cur.nodeType===n.nodeType&&cur.nodeName===n.nodeName)m=cur;
    if(!m){a.insertBefore(n,cur);continue;}
    if(m===cur)cur=cur.nextSibling;else a.insertBefore(m,cur);
    patchEl(m,n);
  }
  while(cur){const nx=cur.nextSibling;if(!cur._gone)cur.remove();cur=nx;}
}
function patchEl(m,n){
  if(m.nodeType!==1){if(m.nodeValue!==n.nodeValue)m.nodeValue=n.nodeValue;return;}
  for(const at of [...m.attributes])if(!n.hasAttribute(at.name))m.removeAttribute(at.name);
  for(const at of n.attributes)if(m.getAttribute(at.name)!==at.value)m.setAttribute(at.name,at.value);
  if(m.nodeName==='INPUT'){
    if(m.type==='checkbox')m.checked=n.hasAttribute('checked');
    else if(m!==document.activeElement&&m.type!=='file'&&m.value!==(n.getAttribute('value')||''))m.value=n.getAttribute('value')||'';
  }
  if(m.nodeName.includes('-')||m.hasAttribute('data-static'))return;
  syncKids(m,n);
  if(m.nodeName==='SELECT'){const s=n.querySelector('option[selected]');if(s&&m!==document.activeElement)m.value=s.value;}
}
function dropEl(c){
  if(!c.hasAttribute('data-leave')||calm()){c.remove();return;}
  c._gone=true;c.style.pointerEvents='none';c.setAttribute('aria-hidden','true');c.style.overflow='hidden';
  const h=c.offsetHeight,w=c.offsetWidth,x=c.dataset.leave==='x';
  const a=c.animate(x?[{width:w+'px',opacity:1},{width:0,opacity:0,paddingInline:0,marginInline:0}]
    :[{height:h+'px',opacity:1},{height:0,opacity:0,paddingBlock:0,marginBlock:0}],{duration:200,easing:'ease-in-out'});
  a.onfinish=a.oncancel=()=>c.remove();
}

/* ---------- Rollende Zahl ---------- */
customElements.define('roll-num',class extends HTMLElement{
  static get observedAttributes(){return['v'];}
  attributeChangedCallback(_,old,v){
    v=v||'';
    if(old===null||calm()||!this.isConnected){this.textContent=v;return;}
    const o=[...(old||'')].reverse(),up=parseNum(v)>=parseNum(old);
    this.textContent='';
    [...v].forEach((ch,i,all)=>{
      const s=document.createElement('span');s.textContent=ch;this.append(s);
      if(o[all.length-1-i]!==ch&&/\d/.test(ch))
        s.animate([{transform:`translateY(${up?'55%':'-55%'})`,opacity:0},{transform:'none',opacity:1}],
          {duration:240,easing:'cubic-bezier(.2,.9,.3,1.2)'});
    });
  }
});

/* ---------- Meldungen ---------- */
function toast(msg,{act,cb,ms=2600,col}={}){
  const box=$('#toasts');
  while(box.children.length>2)box.firstElementChild.remove();
  const el=document.createElement('div');el.className='toast';
  el.innerHTML=`${col?`<i class="dot" style="background:${col}"></i>`:''}<span>${esc(msg)}</span>${act?`<button type="button">${esc(act)}</button>`:''}`;
  const off=()=>{clearTimeout(tm);const a=anim(el,[{opacity:1},{opacity:0,transform:'translateY(8px)'}],{duration:160});if(a)a.onfinish=()=>el.remove();else el.remove();};
  if(act)$('button',el).onclick=()=>{off();cb();};
  box.append(el);
  anim(el,[{opacity:0,transform:'translateY(16px) scale(.96)'},{opacity:1,transform:'none'}]);
  const tm=setTimeout(off,ms);
  return off;
}

/* ---------- Dialoge ---------- */
const sheets=[];
function openSheet({title,body,cls='',onClose,id}){
  if(id){const o=sheets.find(s=>s.id===id);if(o)return o;}
  const w=document.createElement('div');w.className='sheet-wrap '+cls;
  w.innerHTML=`<div class="scrim"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
    <header class="sheet-h"><i class="grab"></i><h2>${esc(title)}</h2><button type="button" class="ib" data-act="closeSheet" aria-label="Schließen">${ico('x')}</button></header>
    <div class="sheet-b"></div></section>`;
  const s={id,w,back:document.activeElement,onClose,
    render(){morph($('.sheet-b',w),body());},
    title(t){$('h2',w).textContent=t;},
    close(){
      const i=sheets.indexOf(s);if(i<0)return;
      sheets.splice(i,1);inertUnder();
      const box=$('.sheet',w),a=anim(box,[{transform:'none',opacity:1},{transform:'translateY(40px)',opacity:0}],{duration:170,easing:'ease-in'});
      anim($('.scrim',w),[{opacity:1},{opacity:0}],{duration:170,fill:'forwards'});
      w.style.pointerEvents='none';
      if(a)a.onfinish=()=>w.remove();else w.remove();
      if(s.back&&s.back.isConnected)s.back.focus({preventScroll:true});
      if(onClose)onClose();
    }};
  $('.scrim',w).onclick=()=>s.close();
  dragClose(w,s);
  $('#sheets').append(w);sheets.push(s);s.render();inertUnder();
  $('.sheet',w).focus({preventScroll:true});
  return s;
}
function inertUnder(){
  $('#app').inert=sheets.length>0;
  sheets.forEach((s,i)=>s.w.inert=i<sheets.length-1);
}
const topSheet=()=>sheets[sheets.length-1];
function dragClose(w,s){
  const h=$('.sheet-h',w),box=$('.sheet',w);let y0=null,dy=0;
  h.addEventListener('pointerdown',e=>{if(e.target.closest('button')||innerWidth>=760)return;y0=e.clientY;dy=0;h.setPointerCapture(e.pointerId);});
  h.addEventListener('pointermove',e=>{if(y0===null)return;dy=Math.max(0,e.clientY-y0);box.style.transform=`translateY(${dy}px)`;});
  const up=()=>{if(y0===null)return;y0=null;if(dy>90)s.close();else{anim(box,[{transform:`translateY(${dy}px)`},{transform:'none'}]);box.style.transform='';}};
  h.addEventListener('pointerup',up);h.addEventListener('pointercancel',up);
}
function ask({title,text='',ok='OK',danger}){
  return new Promise(res=>{
    let r=false;
    const s=openSheet({title,cls:'small',onClose:()=>res(r),body:()=>`${text?`<p class="lead">${esc(text)}</p>`:''}
      <div class="row2"><button type="button" class="btn" data-act="closeSheet">Abbrechen</button>
      <button type="button" class="btn ${danger?'danger':'main'}" data-ok>${esc(ok)}</button></div>`});
    $('[data-ok]',s.w).onclick=()=>{r=true;s.close();};
    $('[data-ok]',s.w).focus();
  });
}
function askText({title,label='',value='',ok='Speichern',ph='',mode='text',max=40}){
  return new Promise(res=>{
    let r=null;
    const s=openSheet({title,cls:'small',onClose:()=>res(r),body:()=>`<form data-static>
      <label class="fld"><span>${esc(label)}</span><input class="in" value="${esc(value)}" placeholder="${esc(ph)}" inputmode="${mode}" maxlength="${max}" autocomplete="off"></label>
      <div class="row2"><button type="button" class="btn" data-act="closeSheet">Abbrechen</button><button class="btn main">${esc(ok)}</button></div></form>`});
    const i=$('input',s.w);i.focus();i.select();
    $('form',s.w).onsubmit=e=>{e.preventDefault();r=i.value.trim();s.close();};
  });
}

/* ---------- Dateien & Teilen ---------- */
function saveFile(name,text,type){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
async function shareText(title,text,url){
  if(navigator.share){try{await navigator.share(url?{title,text,url}:{title,text});return;}catch(e){if(e.name==='AbortError')return;}}
  await copyText(url||text);
}
async function copyText(t){
  try{await navigator.clipboard.writeText(t);toast('Kopiert');}
  catch(e){toast('Kopieren nicht möglich');}
}
function printHTML(html,cls=''){
  const p=$('#print');p.className=cls;p.innerHTML=html;
  requestAnimationFrame(()=>window.print());
}
