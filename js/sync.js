'use strict';
/* Gemeinsame Sitzung: Geräte gleichen ihre Datensätze direkt ab.
   Wege: Fenster (BroadcastChannel), Vermittler (MQTT über WSS), direkt (WebRTC).
   Alles außerhalb des Geräts ist mit dem Sitzungscode verschlüsselt (AES-GCM). */

const RELAYS=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://mqtt.eclipseprojects.io/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const ABC='ABCDEFGHJKMNPQRSTVWXYZ23456789';
const newCode=()=>Array.from(crypto.getRandomValues(new Uint32Array(10)),n=>ABC[n%ABC.length]).join('');
const normCode=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const showCode=c=>c?c.slice(0,5)+'-'+c.slice(5):'';
const codeOk=c=>c.length===10&&[...c].every(x=>ABC.includes(x));

/* ---------- MQTT 3.1.1, nur QoS 0 ---------- */
class Relay{
  constructor(url,topic,onMsg,onState){Object.assign(this,{url,topic,onMsg,onState,live:false,dead:false,wait:1000,buf:new Uint8Array(0)});this.open();}
  open(){
    if(this.dead)return;
    let ws;try{ws=new WebSocket(this.url,'mqtt');}catch(e){return this.retry();}
    this.ws=ws;ws.binaryType='arraybuffer';this.buf=new Uint8Array(0);
    ws.onopen=()=>ws.send(this.pack(0x10,[...this.str('MQTT'),4,2,0,40,...this.str('gs'+rid(16))]));
    ws.onmessage=e=>{if(this.ws===ws)this.feed(new Uint8Array(e.data));};
    ws.onclose=()=>{if(this.ws===ws)this.lost();};
    this.tmo=setTimeout(()=>{if(this.ws===ws&&!this.live)ws.close();},9000);
  }
  lost(){
    clearInterval(this.ping);clearTimeout(this.tmo);this.ws=null;
    if(this.live){this.live=false;this.onState();}
    this.retry();
  }
  retry(){if(this.dead)return;clearTimeout(this.re);this.re=setTimeout(()=>this.open(),this.wait*(.7+Math.random()*.6));this.wait=Math.min(20000,this.wait*1.8);}
  now(){if(!this.dead&&!this.ws){clearTimeout(this.re);this.wait=1000;this.open();}}
  close(){this.dead=true;clearTimeout(this.re);clearTimeout(this.tmo);clearInterval(this.ping);const w=this.ws;this.ws=null;this.live=false;if(w)try{w.close();}catch(e){}}
  str(s){const b=new TextEncoder().encode(s);return[b.length>>8,b.length&255,...b];}
  pack(type,body){
    const l=[];let n=body.length;do{let d=n%128;n=n>>7;if(n)d|=128;l.push(d);}while(n);
    const out=new Uint8Array(1+l.length+body.length);out[0]=type;out.set(l,1);out.set(body,1+l.length);return out;
  }
  pub(bytes){
    if(!this.live||this.ws.readyState!==1)return false;
    const t=this.str(this.topic),b=new Uint8Array(t.length+bytes.length);b.set(t);b.set(bytes,t.length);
    this.ws.send(this.pack(0x30,b));return true;
  }
  feed(d){
    if(this.buf.length){const j=new Uint8Array(this.buf.length+d.length);j.set(this.buf);j.set(d,this.buf.length);d=j;}
    for(;;){
      let n=0,s=0,i=1,ok=false;
      while(i<d.length&&i<5){const c=d[i++];n|=(c&127)<<s;s+=7;if(!(c&128)){ok=true;break;}}
      if(!ok||d.length<i+n)break;
      this.frame(d[0],d.subarray(i,i+n));d=d.subarray(i+n);
    }
    this.buf=d.slice();
  }
  frame(h,b){
    const ty=h>>4;
    if(ty===2){if(b[1]!==0)return this.ws.close();this.ws.send(this.pack(0x82,[0,1,...this.str(this.topic),0]));}
    else if(ty===9){
      if(b[2]===128)return this.ws.close();
      clearTimeout(this.tmo);this.live=true;this.wait=1000;
      this.ping=setInterval(()=>{if(this.ws&&this.ws.readyState===1)this.ws.send(new Uint8Array([0xC0,0]));},25000);
      this.onState();
    }
    else if(ty===3){const l=b[0]<<8|b[1],q=h>>1&3;this.onMsg(b.slice(2+l+(q?2:0)));}
  }
}

/* ---------- Sitzung ---------- */
const BEAT=5000,GONE=17000;
const Sync={
  code:null,key:null,room:'',relays:[],peers:new Map(),bc:null,started:0,follow:null,paying:false,role:'',busy:0,out:new Set(),iv:new Set(),_subs:[],
  on(fn){this._subs.push(fn);},
  emit(why,p){this._subs.forEach(f=>f(why,p));},
  can:()=>!!(self.crypto&&crypto.subtle&&self.WebSocket),

  /* gleiches Gerät, andere Fenster */
  local(){
    if(this.bc)this.bc.close();this.bc=null;this.drop();
    this.started=Date.now();
    if('BroadcastChannel' in self){this.bc=new BroadcastChannel('gstand-'+Doc.ws.id);this.bc.onmessage=e=>this.recv(e.data,'tab');}
    clearInterval(this.tm);this.tm=setInterval(()=>this.beat(),BEAT);
    this.hello();
  },
  async start(code,url){
    this.stop(true);
    this.code=code;const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveBits']);
    const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode('gstand-sitzung'),iterations:200000},raw,384));
    const key=await crypto.subtle.importKey('raw',bits.slice(16),'AES-GCM',false,['encrypt','decrypt']);
    if(this.code!==code)return;
    this.key=key;this.room=Array.from(bits.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
    this.started=Date.now();
    this.relays=(url?[url]:RELAYS).map(u=>new Relay(u,'gstand/'+this.room,b=>this.open(b),()=>this.relayState()));
    this.emit('state');
  },
  stop(quiet){
    if(this.code&&!quiet)this.send({y:'bye'});
    const rs=this.relays;this.relays=[];
    setTimeout(()=>rs.forEach(r=>r.close()),quiet?0:250);
    this.code=this.key=null;this.room='';this.follow=null;this.busy=0;
    for(const [k,p] of this.peers)if(p.via!=='tab'){this.closeRtc(p);this.peers.delete(k);}
    this.emit('state');
  },
  drop(){for(const p of this.peers.values())this.closeRtc(p);this.peers.clear();},
  relayState(){
    if(this.relays.some(r=>r.live)){for(const p of this.peers.values())p.fresh=true;this.hello();}
    this.emit('state');
  },
  get live(){return this.relays.some(r=>r.live)||[...this.peers.values()].some(p=>p.dc);},
  get state(){return!this.code?'off':this.live?'live':navigator.onLine===false?'offline':'connect';},
  wake(){this.relays.forEach(r=>r.now());this.hello();},

  /* Teilnehmer, je Gerät einmal */
  members(){
    const m=new Map();
    for(const p of [...this.peers.values()].sort((a,b)=>b.last-a.last))if(p.d&&p.d!==me.dev&&p.role!=='display'&&!m.has(p.d))m.set(p.d,p);
    return[...m.values()].sort((a,b)=>a.u-b.u);
  },
  displays(){return[...this.peers.values()].filter(p=>p.role==='display');},
  at(o){return this.members().filter(p=>p.o===o);},

  /* ---------- Senden ---------- */
  hi(){return{y:'hi',d:me.dev,n:myName(),c:me.col,o:cur,p:this.paying,w:self.view||'',u:this.started,role:this.role,a:document.hidden,r:Doc.root()};},
  hello(){clearTimeout(this.ht);this.ht=setTimeout(()=>{if(Doc.ws)this.send(this.hi());},30);},
  beat(){
    const n=Date.now();let ch=false;
    for(const [k,p] of this.peers)if(n-p.last>(p.a?300000:GONE)){this.closeRtc(p);this.peers.delete(k);ch=true;}
    if(ch)this.emit('peers');
    this.send(this.hi());
  },
  changed(keys){
    keys.forEach(k=>this.out.add(k));
    if(!this.ot)this.ot=setTimeout(()=>{
      this.ot=0;const r=[...this.out].map(k=>Doc.recs.get(k)).filter(Boolean);this.out.clear();
      this.batch(r,x=>({y:'op',x}));
    },45);
  },
  batch(recs,mk,to){
    let b=[],n=0;
    for(const r of recs){const l=JSON.stringify(r).length;if(b.length&&n+l>12000){this.send(mk(b),to);b=[];n=0;}b.push(r);n+=l;}
    if(b.length)this.send(mk(b),to);
  },
  async send(m,to){
    m={f:INST,...m};
    const p=to&&this.peers.get(to);
    if(this.bc&&(!p||p.via==='tab'))this.bc.postMessage(m);
    if(!this.key||p&&p.via==='tab')return;
    const key=this.key,rs=this.relays,iv=crypto.getRandomValues(new Uint8Array(12));
    const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(m))));
    if(this.key!==key&&m.y!=='bye')return;
    const b=new Uint8Array(12+ct.length);b.set(iv);b.set(ct,12);
    if(p&&p.dc&&this.dcSend(p,b))return;
    let gap=m.y==='hi'||m.y==='bye'||!!p,any=false;
    if(!p)for(const q of this.peers.values())if(q.via!=='tab'){any=true;if(!(q.dc&&this.dcSend(q,b)))gap=true;}
    if(gap||!any)rs.forEach(r=>r.pub(b));
  },
  dcSend(p,b){try{if(p.dc.readyState!=='open')return false;p.dc.send(b);return true;}catch(e){return false;}},

  /* ---------- Empfangen ---------- */
  async open(b){
    if(!this.key||b.length<28)return;
    const id=String.fromCharCode(...b.subarray(0,12));
    if(this.iv.has(id))return;this.iv.add(id);if(this.iv.size>600)this.iv.delete(this.iv.values().next().value);
    let m;try{m=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12)},this.key,b.subarray(12))));}catch(e){return;}
    this.recv(m,'net');
  },
  recv(m,via){
    if(!m||m.f===INST||!/^[0-9a-z]{6}$/.test(m.f))return;
    let p=this.peers.get(m.f);
    if(m.y==='bye'){if(p){this.closeRtc(p);this.peers.delete(m.f);this.emit('left',p);}return;}
    if(m.y==='hi'){
      const neu=!p;
      if(neu){p={id:m.f,via,mis:0,fresh:true};this.peers.set(m.f,p);}
      if(via==='tab')p.via='tab';
      const was=p.o+'|'+p.p+'|'+p.n+'|'+p.c+'|'+p.a;
      Object.assign(p,{last:Date.now(),d:ID(m.d),n:S(m.n,24)||'Kasse',c:Math.abs(N(m.c)|0),o:ID(m.o),p:!!m.p,w:S(m.w,12),u:N(m.u),role:m.role==='display'?'display':'',a:!!m.a,r:S(m.r,12)});
      if(neu){this.hello();this.emit('join',p);if(p.via!=='tab')this.rtc(p);}
      else if(was!==p.o+'|'+p.p+'|'+p.n+'|'+p.c+'|'+p.a)this.emit('peers');
      this.compare(p);
      if(this.follow&&this.follow===p.d)this.emit('follow',p);
      return;
    }
    if(p)p.last=Date.now();
    if(m.y==='op'||m.y==='rs'){
      if(Array.isArray(m.x))Doc.apply(m.x.slice(0,2000),{peer:p});
      if(m.y==='rs'&&m.to===INST&&Array.isArray(m.need)){
        this.busy=0;const need=new Set(m.need);
        const r=[...Doc.recs.values()].filter(x=>need.has(fnv(x.k)&255));
        this.batch(r,x=>({y:'rs',to:m.f,x}),m.f);this.emit('synced');this.hello();
      }
      return;
    }
    if(m.to!==INST)return;
    if(m.y==='dg'&&Array.isArray(m.b)){
      const need=[];for(let i=0;i<256;i++)if((m.b[i]>>>0)!==Doc.buckets[i])need.push(i);
      const s=new Set(need),r=[...Doc.recs.values()].filter(x=>s.has(fnv(x.k)&255));
      this.batch(r,x=>({y:'rs',to:m.f,x}),m.f);this.send({y:'rs',to:m.f,x:[],need},m.f);
    }
    if(m.y==='rt'&&p)this.signal(p,m.s);
  },
  /* Prüfsummen ungleich: fehlende Datensätze nachholen */
  compare(p){
    const first=p.fresh;p.fresh=false;
    if(p.r===Doc.root()){p.mis=0;return;}
    p.mis++;
    const mine=this.started>p.u||(this.started===p.u&&INST>p.id);
    if((first&&mine||p.mis>2)&&Date.now()>this.busy){p.mis=0;this.busy=Date.now()+4000;this.send({y:'dg',to:p.id,b:[...Doc.buckets]},p.id);}
  },

  /* ---------- WebRTC im selben Netz ---------- */
  rtc(p){
    if(!self.RTCPeerConnection||INST>p.id||p.pc)return;
    const pc=this.pc(p);p.dcNew=pc.createDataChannel('d');this.dc(p,p.dcNew);
    pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>this.ice(pc)).then(()=>this.send({y:'rt',to:p.id,s:{t:'offer',d:pc.localDescription.sdp}},p.id)).catch(()=>{});
  },
  pc(p){
    this.closeRtc(p);
    const pc=p.pc=new RTCPeerConnection({iceServers:[]});
    pc.ondatachannel=e=>this.dc(p,e.channel);
    pc.onconnectionstatechange=()=>{
      if(['failed','disconnected','closed'].includes(pc.connectionState)&&p.pc===pc){
        this.closeRtc(p);this.emit('state');
        setTimeout(()=>{if(this.peers.get(p.id)===p&&this.key)this.rtc(p);},15000);
      }
    };
    return pc;
  },
  dc(p,ch){
    ch.binaryType='arraybuffer';
    ch.onopen=()=>{p.dc=ch;this.emit('state');this.hello();};
    ch.onclose=()=>{if(p.dc===ch){p.dc=null;this.emit('state');}};
    ch.onmessage=e=>this.open(new Uint8Array(e.data));
  },
  ice(pc){return new Promise(ok=>{if(pc.iceGatheringState==='complete')return ok();const t=setTimeout(ok,1500);pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);ok();}};});},
  async signal(p,s){
    if(!self.RTCPeerConnection||!s||typeof s.d!=='string')return;
    try{
      if(s.t==='offer'){
        const pc=this.pc(p);await pc.setRemoteDescription({type:'offer',sdp:s.d});
        await pc.setLocalDescription(await pc.createAnswer());await this.ice(pc);
        this.send({y:'rt',to:p.id,s:{t:'answer',d:pc.localDescription.sdp}},p.id);
      }else if(s.t==='answer'&&p.pc&&p.pc.signalingState==='have-local-offer')await p.pc.setRemoteDescription({type:'answer',sdp:s.d});
    }catch(e){}
  },
  closeRtc(p){const pc=p.pc;p.pc=p.dc=null;if(pc)try{pc.close();}catch(e){}}
};
Doc.on((ch,from)=>{if(from.local)Sync.changed(ch);});
addEventListener('online',()=>Sync.wake());
addEventListener('offline',()=>Sync.emit('state'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)Sync.send(Sync.hi());else Sync.wake();});
addEventListener('pagehide',()=>{if(Sync.bc)Sync.bc.postMessage({f:INST,y:'bye'});if(Sync.code)Sync.send({y:'bye'});});

/* ---------- Beitreten & Verlassen ---------- */
const joinLink=()=>{
  const u=location.origin==='null'||!location.protocol.startsWith('http')?'https://p0keclaw.github.io/getraenkestand/':location.origin+location.pathname;
  return u+'#join='+showCode(Sync.code)+(Doc.ws.relay?'&relay='+encodeURIComponent(Doc.ws.relay):'');
};
async function shareWs(code){
  Doc.ws.code=code||newCode();
  await DB.saveWs(Doc.ws);await Sync.start(Doc.ws.code,Doc.ws.relay);
}
async function joinWs(code,relay){
  const all=await DB.listWs();
  let ws=all.find(w=>w.code===code||w.past===code);
  if(!ws)ws=await createWs('Sitzung '+showCode(code),[]);
  ws.code=code;if(relay)ws.relay=relay;await DB.saveWs(ws);
  await switchWs(ws);
}
async function leaveWs(){
  Doc.ws.past=Doc.ws.code;Doc.ws.code=null;await DB.saveWs(Doc.ws);Sync.stop();
}
async function switchWs(ws){
  Sync.stop();last=null;
  await loadWs(ws);openCur();Sync.local();
  if(ws.code)await Sync.start(ws.code,ws.relay);
  renderAll();
}
