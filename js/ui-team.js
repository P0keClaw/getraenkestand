'use strict';
/* Team: gemeinsame Sitzung */
const STATE={live:'Verbunden',connect:'Verbinde',offline:'Offline',off:''};
function teamSheet(){
  if(!Sync.can()){openSheet({title:'Team',cls:'small',body:()=>'<p class="lead">Gemeinsame Kasse braucht eine sichere Verbindung (HTTPS).</p>'});return;}
  const s=openSheet({id:'team',title:'Team',body:()=>Sync.code?teamOn():teamOff()});
  s.w.addEventListener('submit',e=>{e.preventDefault();doJoin(e.target.elements.code.value);});
}
const nameFld=()=>`<div class="me">${avatar({n:myName(),c:me.col})}<label class="fld"><span>Dein Name</span><input class="in" data-in="myName" value="${esc(me.name)}" placeholder="z. B. Anna" maxlength="24" autocomplete="off"></label>
  <div class="cols-p" role="radiogroup" aria-label="Farbe">${MEMBER.map((c,i)=>`<button type="button" role="radio" aria-checked="${me.col%8===i}" class="sw-c${me.col%8===i?' on':''}" style="--m:${c}" data-act="myCol" data-a="${i}" aria-label="Farbe ${i+1}"></button>`).join('')}</div></div>`;
function teamOff(){
  return `<p class="lead">Mehrere Geräte, eine Kasse: Bons, Preise, Bestand und Umsatz laufen live zusammen.</p>${nameFld()}
    <button type="button" class="btn main wide" data-act="startTeam">${ico('users-round')}Sitzung starten</button>
    <div class="or">oder beitreten</div>
    <form class="join"><input class="in code" name="code" placeholder="XXXXX-XXXXX" maxlength="13" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Sitzungscode"><button class="btn">Beitreten</button></form>
    ${'BarcodeDetector' in self?`<button type="button" class="btn wide" data-act="scanCode">${ico('scan-line')}QR-Code scannen</button>`:'<p class="dim">Oder QR-Code mit der Kamera-App scannen.</p>'}
    <details class="tbl"><summary>Eigener Vermittler</summary><input class="in" data-in="relay" value="${esc(Doc.ws.relay||'')}" placeholder="wss://mein-server/mqtt" inputmode="url" autocomplete="off" spellcheck="false" aria-label="MQTT-Adresse"><p class="fine">MQTT über WebSocket. Leer lassen für öffentliche Vermittler.</p></details>
    <p class="fine">Daten laufen verschlüsselt über einen Vermittler. Lesen können sie nur Geräte mit dem Code.</p>`;
}
function teamOn(){
  const ms=Sync.members(),ds=Sync.displays().filter(p=>p.via!=='tab'),direct=[...Sync.peers.values()].filter(p=>p.dc).length;
  return `<div class="t-st ${Sync.state}"><i></i><b>${STATE[Sync.state]}</b><span class="dim">${direct?`${direct}× direkt im selben Netz`:Sync.state==='live'?'über Vermittler':Sync.state==='offline'?'Kasse läuft weiter, Abgleich folgt':''}</span></div>
    <div class="inv"><div class="inv-q">${qrSVG(joinLink())}</div><div class="inv-t"><span class="dim">Sitzungscode</span><b class="inv-c">${showCode(Sync.code)}</b>
      <button type="button" class="btn main" data-act="shareCode">${ico('share-2')}Einladen</button><button type="button" class="btn" data-act="copyCode">${ico('copy')}Code kopieren</button></div></div>
    <h3>Dabei</h3><ul class="mem"><li data-k="me">${avatar({n:myName(),c:me.col})}<span class="mem-n">${esc(myName())} <small>du</small></span></li>
      ${ms.map(p=>{const o=orderOf(p.o),t=o?calc(o):null,same=Sync.follow===p.d;return `<li data-k="${p.d}" class="${p.a?'away':''}">${avatar(p)}<span class="mem-n">${esc(p.n)}<small>${p.a?'im Hintergrund':p.p?'kassiert':t&&t.any?`${esc(orderName(o.m))}, ${eur(t.total)}`:'bereit'}</small></span>
        <button type="button" class="btn sm${same?' main':''}" data-act="follow" data-a="${p.d}">${same?'Gemeinsamer Bon':'Mitmachen'}</button></li>`;}).join('')}
      ${ds.map(p=>`<li data-k="${p.id}"><b class="av disp-av">${ico('monitor')}</b><span class="mem-n">Kundenanzeige</span></li>`).join('')}
      ${ms.length?'':'<li class="dim" data-k="none">Noch niemand dabei.</li>'}</ul>
    ${nameFld()}
    <div class="row2"><button type="button" class="btn" data-act="renewCode">${ico('rotate-ccw')}Neuer Code</button><button type="button" class="btn danger" data-act="leaveTeam">${ico('log-out')}Verlassen</button></div>`;
}
async function doJoin(raw,relay){
  const c=normCode(raw);
  if(!codeOk(c)){toast('Code prüfen');return;}
  if(Sync.code===c){toast('Du bist schon dabei');return;}
  if(relay&&!/^wss?:\/\//.test(relay))relay='';
  sheets.slice().forEach(s=>s.close());
  await joinWs(c,relay||Doc.ws.relay);setView('kasse');teamSheet();
}
Object.assign(ACT,{
  team(){teamSheet();},
  myCol(_,a){me.col=+a;saveMe();Sync.hello();render();},
  async startTeam(){await shareWs();beep('join');render();},
  shareCode(){shareText(Doc.cfg('name','')||'Getränkestand','Mitmachen an der Kasse: '+showCode(Sync.code),joinLink());},
  copyCode(){copyText(showCode(Sync.code));},
  follow(_,a){
    if(Sync.follow===a){Sync.follow=null;render();return;}
    const p=Sync.members().find(x=>x.d===a);if(!p)return;
    Sync.follow=a;hideLast();if(p.o)goOrder(p.o);topSheet()?.close();setView('kasse');toast(`Gemeinsamer Bon mit ${p.n}`,{col:memberCol(p.c)});
  },
  unfollow(){Sync.follow=null;hideLast();newOrder();render();},
  async renewCode(){
    if(!await ask({title:'Neuer Code?',text:'Alle anderen Geräte müssen neu beitreten.',ok:'Neuer Code'}))return;
    Sync.stop();await shareWs(newCode());render();
  },
  async leaveTeam(){
    if(!await ask({title:'Sitzung verlassen?',text:'Eine Kopie der Daten bleibt auf diesem Gerät.',ok:'Verlassen',danger:true}))return;
    await leaveWs();render();toast('Sitzung verlassen');
  },
  async scanCode(){
    let st;try{st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});}catch(e){toast('Kamera nicht verfügbar');return;}
    let on=true;
    const s=openSheet({title:'QR-Code scannen',cls:'small',onClose:()=>{on=false;st.getTracks().forEach(t=>t.stop());},body:()=>'<video data-static playsinline muted class="cam"></video>'});
    const v=$('video',s.w);v.srcObject=st;await v.play().catch(()=>{});
    const det=new BarcodeDetector({formats:['qr_code']});
    while(on){
      try{const [r]=await det.detect(v);const j=r&&parseJoin(r.rawValue.split('#')[1]||r.rawValue);if(j){s.close();doJoin(j.code,j.relay);return;}}catch(e){}
      await new Promise(r=>setTimeout(r,250));
    }
  }
});
function parseJoin(h){
  const q=new URLSearchParams(String(h||'').replace(/^#/,'')),c=normCode(q.get('join')||(/^[\w-]{10,12}$/.test(h)?h:''));
  return codeOk(c)?{code:c,relay:q.get('relay')||''}:null;
}

CHG.relay=el=>{const v=el.value.trim();if(v&&!/^wss?:\/\/\S+$/.test(v)){toast('Adresse muss mit wss:// beginnen');return;}Doc.ws.relay=v||undefined;DB.saveWs(Doc.ws);};

/* ---------- Ereignisse ---------- */
Sync.on((why,p)=>{
  if(why==='join'&&p.via!=='tab'&&p.role!=='display'&&[...Sync.peers.values()].filter(x=>x.d===p.d).length===1){toast(`${p.n} ist dabei`,{col:memberCol(p.c)});beep('join');}
  if(why==='left'&&p.via!=='tab'&&p.role!=='display'&&!Sync.members().some(x=>x.d===p.d))toast(`${p.n} ist weg`,{col:memberCol(p.c)});
  if(why==='follow'&&p.o&&p.o!==cur&&!Doc.recs.has('b:'+p.o)&&!sheets.some(s=>s.id==='pay'))goOrder(p.o);
  render();
});
/* Änderungen anderer Geräte sichtbar machen */
function remoteFx(ch,from){
  const p=from.peer,col=p?memberCol(p.c):'var(--brand)';
  if(ch.has('b:'+cur)){
    const b=Doc.get('b:'+cur);sheets.filter(s=>s.id==='pay').forEach(s=>s.close());hideLast();newOrder();
    if(!b.gone)toast(`${b.by||'Anderes Gerät'} hat kassiert: ${eur(b.total)}`,{col:memberCol(b.col)});
  }else if(ch.has('o:'+cur)&&Doc.get('o:'+cur)===null){cur=rid(12);ls.set(curKey(),cur);}
  if(ch.has('o:'+cur)&&view==='kasse'){
    const was=new Map($$('#bon .lines li').map(l=>[l.dataset.k,$('.step b',l).textContent]));
    requestAnimationFrame(()=>requestAnimationFrame(()=>$$('#bon .lines li').forEach(l=>{if(was.get(l.dataset.k)!==$('.step b',l)?.textContent)anim(l,[{backgroundColor:`color-mix(in srgb,${col} 34%,transparent)`},{backgroundColor:'transparent'}],{duration:900,easing:'ease-out'});})));
  }
  if(kitOn()&&[...ch].some(k=>k[0]==='b')){const n=openTickets().length;if(n>ticketN&&view==='ausgabe')beep('ticket');}
}
let ticketN=0;
