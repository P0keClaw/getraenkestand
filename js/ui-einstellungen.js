'use strict';
/* Einstellungen, Veranstaltungen, Daten */
let wsList=[],installEv=null;
const opt=(v,t,s)=>`<option value="${v}" ${String(v)===String(s)?'selected':''}>${t}</option>`;
const setRow=(l,s,ctl)=>`<label class="row between"><span><b>${l}</b>${s?`<small class="dim">${s}</small>`:''}</span>${ctl}</label>`;
const swP=k=>`<input type="checkbox" class="sw" data-in="prefBool" data-a="${k}" ${prefs[k]?'checked':''}>`;
const swC=(k,d)=>`<input type="checkbox" class="sw" data-in="cfgBool" data-a="${k}" ${Doc.cfg(k,d)?'checked':''}>`;
const selP=(k,o)=>`<select class="in" data-in="prefSel" data-a="${k}">${o.map(([v,t])=>opt(v,t,prefs[k])).join('')}</select>`;

VIEWS.einstellungen=()=>`<div class="page"><header class="pg-h"><h1>Einstellungen</h1></header>
  <div class="mas"><section class="card"><h2>Stand</h2>
    ${setRow('Name','Auf Belegen und Kundenanzeige',`<input class="in" data-in="wsName" value="${esc(Doc.cfg('name','')||Doc.ws.name)}" maxlength="40" autocomplete="off">`)}
    ${setRow('Kartenzahlung','Zahlart beim Kassieren wählen',swC('card',false))}${setRow('Trinkgeld','Beim Kassieren erfassen',swC('tip',true))}
    ${setRow('Ausgabe','Bestellungen mit Nummer für Küche oder Theke',`<input type="checkbox" class="sw" data-in="kitOn" ${kitOn()?'checked':''}>`)}
    ${setRow('Aktionspreise','',swC('happy',false))}<p class="fine">Gilt für alle Geräte der Sitzung.</p></section>
  <section class="card"><h2>Dieses Gerät</h2>
    ${setRow('Design','',selP('theme',[['auto','Automatisch'],['light','Hell'],['dark','Dunkel']]))}
    ${setRow('Kachelgröße','',selP('tile',[[120,'Klein'],[150,'Mittel'],[190,'Groß'],[240,'Sehr groß']].concat([120,150,190,240].includes(+prefs.tile)?[]:[[prefs.tile,prefs.tile+' px']])))}
    ${setRow('Spalten','',selP('cols',[['auto','Auto'],[2,'2'],[3,'3'],[4,'4'],[5,'5'],[6,'6']]))}
    ${setRow('Rückgeld-Rechner','',swP('change'))}${setRow('Animationen','',swP('motion'))}${setRow('Vibration','',swP('haptic'))}${setRow('Töne','',swP('sound'))}
    ${setRow('Display anlassen',wakeInfo,`<input type="checkbox" class="sw" data-in="prefBool" data-a="wake" ${prefs.wake?'checked':''} ${'wakeLock' in navigator?'':'disabled'}>`)}</section>
  <section class="card"><h2>Kundenanzeige</h2><p class="dim">Zeigt Preistafel, laufenden Bon und Rückgeld. Als zweites Fenster oder auf einem Gerät der Sitzung.</p>
    <div class="row2"><button type="button" class="btn" data-act="dispWin">${ico('monitor')}Neues Fenster</button><button type="button" class="btn" data-act="dispHere">Dieses Gerät</button></div></section>
  <section class="card"><h2>Veranstaltungen</h2><p class="dim">Jede hat eigene Artikel, Buchungen und Kasse.</p>
    <ul class="wsl">${wsList.map(w=>{const on=w.id===Doc.ws.id;return `<li data-k="${w.id}" class="${on?'on':''}"><button type="button" data-act="wsOpen" data-a="${w.id}" ${on?'disabled':''}><b>${esc(on?Doc.cfg('name','')||w.name:w.name)}</b><small>${on?'geöffnet':new Date(w.created).toLocaleDateString('de-DE')}${w.code?' · Sitzung':''}</small></button>${on?'':`<button type="button" class="ib" data-act="wsDel" data-a="${w.id}" aria-label="Löschen">${ico('trash-2')}</button>`}</li>`;}).join('')}</ul>
    <button type="button" class="btn wide" data-act="wsNew">${ico('plus')}Neue Veranstaltung</button></section>
  <section class="card"><h2>Daten</h2><div class="row2"><button type="button" class="btn" data-act="exportData">${ico('download')}Sichern</button><label class="btn">${ico('upload')}Laden<input type="file" accept="application/json,.json" data-in="importData" hidden></label></div>
    <button type="button" class="btn danger wide" data-act="wipeBook">${ico('trash-2')}Alle Buchungen löschen</button></section>
  <section class="card"><h2>App</h2>${installEv?`<button type="button" class="btn main wide" data-act="install">${ico('download')}App installieren</button>`:''}
    <dl class="keys"><div><dt>1 bis 9</dt><dd>Artikel buchen</dd></div><div><dt>Enter</dt><dd>Kassieren</dd></div><div><dt>N</dt><dd>Neuer Bon</dd></div><div><dt>/</dt><dd>Suchen</dd></div><div><dt>Esc</dt><dd>Schließen</dd></div></dl></section></div></div>`;
async function loadWsList(){wsList=(await DB.listWs()).sort((a,b)=>b.created-a.created);if(!wsList.length&&Doc.ws)wsList=[Doc.ws];render();}

Object.assign(ACT,{
  dispWin(){if(!window.open(location.pathname+'#anzeige','_blank','popup,width=1000,height=700'))toast('Fenster blockiert');},
  dispHere(){location.hash='#anzeige';location.reload();},
  async wsOpen(_,a){const w=wsList.find(x=>x.id===a);if(!w)return;await switchWs(w);setView('kasse');toast(w.name+' geöffnet');},
  async wsNew(){
    const n=await askText({title:'Neue Veranstaltung',label:'Name',ph:'z. B. Sommerfest',ok:'Anlegen'});if(!n)return;
    const keep=[...Doc.recs.values()].filter(r=>r.v&&/^(cat|item|cfg):/.test(r.k)&&!['cfg:name','cfg:reset','cfg:kit'].includes(r.k)).map(r=>[r.k,r.k[0]==='i'?{...r.v,stock:null,out:false}:r.v]);
    if(kitOn())keep.push(['cfg:kit',{v:tick()}]);
    const w=await createWs(n,[['cfg:name',{v:n}],...keep]);
    await switchWs(w);await loadWsList();setView('kasse');toast(n+' angelegt, Angebot übernommen');
  },
  async wsDel(_,a){
    const w=wsList.find(x=>x.id===a);
    if(!w||!await ask({title:`${w.name} löschen?`,text:'Artikel und Buchungen dieser Veranstaltung gehen auf diesem Gerät verloren.',ok:'Löschen',danger:true}))return;
    await DB.delWs(a);loadWsList();
  },
  exportData(){
    saveFile(`standkasse-${dayKey(Date.now())}.json`,JSON.stringify({format:'gstand',name:Doc.cfg('name','')||Doc.ws.name,recs:[...Doc.recs.values()].filter(r=>r.k[0]!=='o')},null,1),'application/json');
  },
  async wipeBook(){
    if(!await ask({title:'Alle Buchungen löschen?',text:`${plural(bookings().length,'Buchung','Buchungen')}, Kassenbewegungen und Abschlüsse werden entfernt${Sync.code?', auf allen Geräten der Sitzung':''}. Artikel bleiben.`,ok:'Löschen',danger:true}))return;
    last=null;Doc.write('cfg:reset',{h:tick()});toast('Buchungen gelöscht');
  },
  install(){if(!installEv)return;installEv.prompt();installEv.userChoice.finally(()=>{installEv=null;render();});}
});
Object.assign(INP,{
  prefBool(el,a){setPref(a,el.checked);if(a==='wake')syncWake();if(a==='sound'&&el.checked)beep('pay');render();},
  prefSel(el,a){setPref(a,/^\d+$/.test(el.value)&&a==='tile'?+el.value:el.value);render();},
  cfgBool(el,a){Doc.write('cfg:'+a,{v:el.checked});},
  kitOn(el){Doc.write('cfg:kit',{v:el.checked?tick():''});},
  query(el){query=el.value;render();},logQ(el){logQ=el.value;logMax=60;render();},
  count(el,a){count[a]=clamp(Math.trunc(parseNum(el.value))||0,0,9999);render();},
  myName(el){me.name=el.value.trim().slice(0,24);saveMe();Sync.hello();render();}
});
CHG.wsName=el=>{const n=el.value.trim();if(n)Doc.write('cfg:name',{v:n});};
CHG.importData=async el=>{
  const f=el.files[0];el.value='';if(!f)return;
  try{
    const d=JSON.parse(await f.text());let name,pairs;
    if(d&&d.format==='gstand'&&Array.isArray(d.recs)){name=S(d.name,40)||'Sicherung';pairs=d.recs.map(r=>[r.k,r.v,r.t]);}
    else if(d&&Array.isArray(d.drinks)){name='Import';pairs=legacyPairs(d,name);}
    else throw 0;
    const w=await createWs(name,pairs);await switchWs(w);await loadWsList();setView('kasse');toast('Geladen als eigene Veranstaltung');
  }catch(e){toast('Datei nicht lesbar');}
};

/* ---------- Display anlassen ---------- */
let wl=null,wakeInfo='wakeLock' in navigator?'':'Vom Browser nicht unterstützt';
async function syncWake(){
  if(!('wakeLock' in navigator))return;
  if(prefs.wake&&!wl&&!document.hidden){
    try{wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null;});wakeInfo='';}
    catch(e){wakeInfo='Konnte nicht aktiviert werden';}
  }else if(!prefs.wake&&wl){try{await wl.release();}catch(e){}wl=null;}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncWake();});
