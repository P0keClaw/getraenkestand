'use strict';
/* Auswertung und Kassensturz */
let statDay='all',statTab='zahlen',count={};

VIEWS.auswertung=()=>`<div class="page"><header class="pg-h"><h1>Auswertung</h1>
    <div class="seg"><button type="button" class="${statTab==='zahlen'?'on':''}" data-act="statTab" data-a="zahlen">Zahlen</button><button type="button" class="${statTab==='sturz'?'on':''}" data-act="statTab" data-a="sturz">Kassensturz</button></div></header>
    ${statTab==='zahlen'?zahlenHTML():sturzHTML()}</div>`;

const kpi=(k,v,s='')=>`<div class="kpi"><span>${k}</span><b>${v}</b>${s?`<small>${s}</small>`:''}</div>`;
function zahlenHTML(){
  const days=daysOf();if(statDay!=='all'&&!days.includes(statDay))statDay='all';
  if(!days.length)return `<div class="empty">${ico('chart-column')}<p>Noch keine Buchungen.</p></div>`;
  const s=stats(statDay),open=stats('all'),out=open.depC-open.retC;
  const bars=(o,col)=>{const k=Object.keys(o).sort((a,b)=>o[b].rev-o[a].rev||o[b].q-o[a].q),max=Math.max(...k.map(x=>o[x].rev),.01);
    return k.map(n=>`<li data-k="${esc(n)}"><span class="hb-n">${col?`<i class="dot" style="background:${catVar(o[n].cid)}"></i>`:''}${esc(n)}<small>${o[n].q!==undefined?o[n].q+'×':plural(o[n].n,'Bon','Bons')}</small></span>
      <span class="hb-t"><i style="width:${Math.max(0,o[n].rev/max*100).toFixed(1)}%"></i></span><span class="hb-v">${eur(o[n].rev)}</span></li>`).join('');};
  return `${days.length>1?`<div class="chips"><button type="button" class="chip${statDay==='all'?' on':''}" data-act="statDay" data-a="all">Gesamt</button>${days.map(d=>`<button type="button" class="chip${statDay===d?' on':''}" data-act="statDay" data-a="${d}">${dayName(d)}</button>`).join('')}</div>`:''}
    <section class="hero"><div><span>Umsatz ohne Pfand</span><b>${eur(s.goods)}</b><small>${plural(s.n,'Bon','Bons')} · ${plural(s.count,'Artikel','Artikel')}${s.voids?` · ${s.voids} storniert`:''}</small></div>
      <div class="hero-b"><button type="button" class="btn sm" data-act="reportPrint">${ico('printer')}Bericht</button><button type="button" class="btn sm" data-act="csv">${ico('download')}CSV</button></div></section>
    <div class="kpis">${kpi('Eingenommen',eur(s.total+s.tip),'inkl. Pfand und Trinkgeld')}${kpi('Schnitt je Bon',eur(s.n?s.goods/s.n:0))}
      ${kpi('Pfand-Saldo',eur(s.depN-s.depR),`${eur(s.depN)} raus, ${eur(s.depR)} zurück`)}${kpi('Pfand unterwegs',out>0?out+'×':'0',statDay==='all'?'':'über alle Tage')}
      ${Doc.cfg('card',false)||s.card?kpi('Bar',eur(s.cash))+kpi('Karte',eur(s.card)):''}${s.tip?kpi('Trinkgeld',eur(s.tip)):''}${s.disc?kpi('Rabatt',eur(s.disc)):''}${s.free?kpi('Aufs Haus',eur(s.free)):''}</div>
    <section class="card"><h2>${chartData(s).byDay?'Umsatz je Tag':'Umsatz je Stunde'}</h2>${chartHTML(s)}</section>
    <div class="cols"><section class="card"><h2>Kategorien</h2><ul class="hb">${bars(s.cats,1)||'<li class="dim">Keine Daten</li>'}</ul></section>
    <section class="card"><h2>Artikel</h2><ul class="hb">${bars(s.items,1)||'<li class="dim">Keine Daten</li>'}</ul></section>
    ${Object.keys(s.users).length>1?`<section class="card"><h2>Team</h2><ul class="hb">${bars(s.users)}</ul></section>`:''}</div>`;
}
function chartData(s){
  const ks=Object.keys(s.slots).map(Number).sort((a,b)=>a-b);
  if(!ks.length)return{p:[],byDay:false};
  if(ks[ks.length-1]-ks[0]>30*36e5){
    const d={};ks.forEach(k=>{const x=dayKey(k);d[x]=(d[x]||0)+s.slots[k];});
    return{byDay:true,p:Object.keys(d).sort().slice(-14).map(k=>({l:fDate(new Date(k+'T12:00').getTime()).replace(/^(\S+) /,''),t:dayName(k),v:r2(d[k])}))};
  }
  const p=[];for(let t=ks[0];t<=ks[ks.length-1];t+=36e5){const h=new Date(t).getHours();p.push({l:String(h),t:`${h} bis ${(h+1)%24} Uhr`,v:r2(s.slots[t]||0)});}
  return{byDay:false,p};
}
function niceMax(m){const e=10**Math.floor(Math.log10(m||1));return[1,2,2.5,5,10].map(x=>x*e).find(x=>x>=m)||10*e;}
function chartHTML(s){
  const {p,byDay}=chartData(s);if(!p.length)return '<p class="dim">Keine Daten</p>';
  const W=clamp(($('#view').clientWidth||720)-70,290,980),Hh=230,L=46,B=26,T=20,max=niceMax(Math.max(...p.map(x=>x.v),1)),ih=Hh-B-T,bw=(W-L)/p.length,w=Math.min(24,bw-2),top=p.reduce((a,x,i)=>x.v>p[a].v?i:a,0);
  const y=v=>T+ih-ih*Math.max(0,v)/max,nice=v=>v>=10||v===0?Math.round(v).toLocaleString('de-DE'):numIn(r2(v)),step=Math.ceil(p.length/(W/34));
  return `<div class="chart" data-chart><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Umsatz im Verlauf">
    ${[0,.5,1].map(f=>`<line x1="${L}" x2="${W}" y1="${y(max*f)}" y2="${y(max*f)}" class="gl"/><text x="${L-8}" y="${y(max*f)+4}" text-anchor="end">${nice(max*f)}</text>`).join('')}
    ${p.map((x,i)=>{const cx=L+bw*i+bw/2,yy=y(x.v),h=T+ih-yy,r=Math.min(4,h);
      return `<g class="cb" tabindex="0" data-tip="${esc(x.t)}: ${eur(x.v)}"><rect x="${L+bw*i}" y="${T}" width="${bw}" height="${ih}" class="hit"/>
      ${h>.5?`<path class="br" style="--i:${i}" d="M${cx-w/2} ${T+ih}v${-(h-r)}q0 ${-r} ${r} ${-r}h${w-2*r}q${r} 0 ${r} ${r}v${h-r}z"/>`:''}
      ${i===top&&x.v>0?`<text x="${clamp(cx,L+24,W-24)}" y="${yy-6}" text-anchor="middle" class="tl">${nice(x.v)} €</text>`:''}
      ${i%step===0?`<text x="${cx}" y="${Hh-8}" text-anchor="middle">${esc(x.l)}</text>`:''}</g>`;}).join('')}</svg><div class="tip" data-static hidden></div></div>
    <details class="tbl"><summary>Als Tabelle</summary><table><tr><th>${byDay?'Tag':'Zeit'}</th><th>Umsatz</th></tr>${p.map(x=>`<tr><td>${esc(x.t)}</td><td>${eur(x.v)}</td></tr>`).join('')}</table></details>`;
}
function chartTip(e){
  const g=e.target.closest&&e.target.closest('.cb');
  $$('.tip').forEach(t=>t.hidden=true);if(!g)return;
  const box=g.closest('.chart'),t=$('.tip',box),a=g.getBoundingClientRect(),b=box.getBoundingClientRect();
  t.textContent=g.dataset.tip;t.hidden=false;t.style.left=clamp(a.left-b.left+a.width/2,t.offsetWidth/2,b.width-t.offsetWidth/2)+'px';
}
['pointerover','focusin','pointerdown'].forEach(n=>document.addEventListener(n,chartTip));

/* ---------- Kassensturz ---------- */
function sturzHTML(){
  const c=cashState(),counted=r2(DENOM.reduce((s,d)=>s+(count[d]||0)*d,0)/100),any=DENOM.some(d=>count[d]),diff=r2(counted-c.expected);
  const row=(a,v,x='')=>`<div class="${x}"><span>${a}</span><span>${v}</span></div>`;
  const closes=Doc.list('z').slice(0,10);
  return `<div class="cols two"><section class="card"><h2>Soll in der Kasse</h2><div class="sums gr">
      ${row(c.last?`Stand Abschluss ${fTime(c.last.at)}`:'Startbestand',eur(c.open))}${row(`Barverkäufe, ${plural(c.n,'Bon','Bons')}`,eur(c.sales))}${c.tip?row('Trinkgeld',eur(c.tip)):''}
      ${row('Einlagen',eur(c.in))}${row('Entnahmen',(c.out?'−':'')+eur(c.out))}${row('Soll',eur(c.expected),'b')}</div>
      <div class="row2"><button type="button" class="btn" data-act="cashMove" data-a="in">${ico('arrow-down-to-line')}Einlage</button><button type="button" class="btn" data-act="cashMove" data-a="out">${ico('arrow-up-from-line')}Entnahme</button></div>
      ${c.moves.length?`<ul class="mv">${c.moves.map(m=>`<li data-k="${m.id}"><span>${esc(m.note)||(m.type==='out'?'Entnahme':'Einlage')}<small>${fTime(m.at)}${m.by?' · '+esc(m.by):''}</small></span><b>${m.type==='out'?'−':'+'}${eur(m.amount)}</b><button type="button" class="ib" data-act="moveDel" data-a="${m.id}" aria-label="Löschen">${ico('trash-2')}</button></li>`).join('')}</ul>`:''}</section>
    <section class="card"><h2>Zählen</h2><div class="count">${DENOM.map(d=>`<label class="${d>=500?'nt':'cn'}"><span>${denomName(d)}</span><input class="in" inputmode="numeric" data-in="count" data-a="${d}" value="${count[d]||''}" placeholder="0" aria-label="Anzahl ${denomName(d)}"></label>`).join('')}</div>
      <div class="sums gr">${row('Gezählt',eur(counted),'b')}${any?row(diff===0?'Stimmt genau':diff>0?'Zu viel':'Es fehlen',eur(Math.abs(diff)),diff===0?'ok':'bad'):''}</div>
      <div class="row2"><button type="button" class="btn" data-act="countReset" ${any?'':'disabled'}>Zurücksetzen</button><button type="button" class="btn main" data-act="closeCash" ${any?'':'disabled'}>${ico('lock')}Abschließen</button></div></section></div>
    ${closes.length?`<h2>Abschlüsse</h2><div class="log">${closes.map(z=>`<div class="lg" data-k="${z.id}"><span class="lg-m"><span class="lg-t">${fFull(z.at)}</span><small>${esc(z.by)} · Soll ${eur(z.expected)}${z.note?' · '+esc(z.note):''}</small></span><span class="lg-v">${eur(z.counted)}<small class="${z.diff?'bad':'ok'}">${z.diff?(z.diff>0?'+':'')+eur(z.diff):'stimmt'}</small></span></div>`).join('')}</div>`:''}`;
}
Object.assign(ACT,{
  statTab(_,a){statTab=a;render();},statDay(_,a){statDay=a;render();},
  countReset(){count={};render();},
  cashMove(_,a){
    pad({title:a==='in'?'Einlage':'Entnahme',ok:'Speichern',money:true,field:'Grund',ph:a==='in'?'z. B. Wechselgeld':'z. B. Tresor'}).then(r=>{
      if(r&&r.n>0)Doc.write('m:'+rid(12),{type:a,amount:r2(r.n),note:r.text,by:myName(),at:Date.now(),h:tick()});});
  },
  async moveDel(_,a){
    const m=Doc.get('m:'+a);if(!m)return;
    Doc.write('m:'+a,{gone:true,h:m.h});
    toast('Gelöscht',{act:'Rückgängig',ms:5000,cb:()=>Doc.write('m:'+a,m)});
  },
  async closeCash(){
    const c=cashState(),counted=r2(DENOM.reduce((s,d)=>s+(count[d]||0)*d,0)/100),diff=r2(counted-c.expected);
    if(!await ask({title:'Kasse abschließen?',text:`Gezählt ${eur(counted)}, Soll ${eur(c.expected)}${diff?`, Differenz ${eur(diff)}`:''}. Der gezählte Betrag ist der neue Startbestand.`,ok:'Abschließen'}))return;
    Doc.write('z:'+rid(12),{expected:c.expected,counted,diff,counts:{...count},by:myName(),at:Date.now(),h:tick()});
    count={};render();toast('Abschluss gespeichert');
  },
  csv(){
    const q=v=>{v=String(v??'');if(/^[=+\-@\t]/.test(v)&&!/^-?[\d.,]+$/.test(v))v="'"+v;return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;},n=v=>r2(v).toFixed(2).replace('.',',');
    const rows=[['Nr','Datum','Zeit','Bediener','Bon','Art','Bezeichnung','Kategorie','Menge','Einzelpreis','Summe','Zahlart','Status']];
    for(const b of [...bookings()].reverse()){
      if(statDay!=='all'&&dayKey(b.at)!==statDay)continue;
      const add=(art,name,cat,qty,p,sum)=>rows.push([bookNo(b),new Date(b.at).toLocaleDateString('de-DE'),fTime(b.at),b.by,b.label,art,name,cat,qty,n(p),n(sum),b.pay==='karte'?'Karte':'Bar',b.void?'storniert':'gültig']);
      b.lines.forEach(l=>add('Artikel',l.name,l.cat,l.q,l.p,l.q*l.p));
      if(b.disc)add('Rabatt',b.free?'Aufs Haus':'Rabatt','',1,-b.disc,-b.disc);
      if(b.depN)add('Pfand','Pfand neu','',b.depC,b.depN/b.depC,b.depN);
      b.rets.forEach(l=>add('Pfand','Pfand zurück',l.cat,l.q,-l.p,-l.q*l.p));
      if(b.tip)add('Trinkgeld','Trinkgeld','',1,b.tip,b.tip);
    }
    saveFile(`umsatz-${dayKey(Date.now())}.csv`,'\ufeff'+rows.map(r=>r.map(q).join(';')).join('\r\n'),'text/csv');
  },
  reportPrint(){
    const s=stats(statDay),c=cashState(),t=(h,r)=>`<h3>${h}</h3><table>${r.map(x=>`<tr>${x.map((y,i)=>`<td${i?' class="r"':''}>${y}</td>`).join('')}</tr>`).join('')}</table>`;
    const by=o=>Object.keys(o).sort((a,b)=>o[b].rev-o[a].rev);
    printHTML(`<h1>${esc(Doc.cfg('name','')||Doc.ws.name)}</h1><p>${statDay==='all'?'Gesamt':dayName(statDay)+', '+statDay.split('-').reverse().join('.')} · erstellt ${fFull(Date.now())}</p>
      ${t('Überblick',[['Umsatz ohne Pfand',eur(s.goods)],['Bons',s.n],['Artikel',s.count],['Pfand ausgegeben',eur(s.depN)],['Pfand zurück',eur(-s.depR)],['Rabatt',eur(s.disc)],['Aufs Haus',eur(s.free)],['Trinkgeld',eur(s.tip)],['Eingenommen bar',eur(s.cash)],['Eingenommen Karte',eur(s.card)],['Storniert',s.voids]])}
      ${t('Artikel',by(s.items).map(n=>[esc(n),s.items[n].q+'×',eur(s.items[n].rev)]))}${t('Kategorien',by(s.cats).map(n=>[esc(n),s.cats[n].q+'×',eur(s.cats[n].rev)]))}
      ${t('Team',by(s.users).map(n=>[esc(n),s.users[n].n+' Bons',eur(s.users[n].rev)]))}${t('Barbestand',[['Start',eur(c.open)],['Barverkäufe und Trinkgeld',eur(c.sales+c.tip)],['Einlagen',eur(c.in)],['Entnahmen',eur(-c.out)],['Soll',eur(c.expected)]])}`,'report');
  }
});
