'use strict';
/* QR-Code: Byte-Modus, Fehlerkorrektur M, Version 1 bis 10 */
const QR_EC=[0,10,16,26,18,24,16,18,22,22,26],QR_BL=[0,1,1,1,2,2,4,4,4,5,5];
function qrMatrix(text){
  const data=new TextEncoder().encode(text);
  const raw=v=>{let r=(16*v+128)*v+64;if(v>=2){const a=Math.floor(v/7)+2;r-=(25*a-10)*a-55;if(v>=7)r-=36;}return r>>3;};
  let v=1;
  for(;;v++){if(v>10)throw new Error('QR: Text zu lang');if(data.length+(v<10?2:3)<=raw(v)-QR_EC[v]*QR_BL[v])break;}
  const cap=raw(v)-QR_EC[v]*QR_BL[v],bits=[];
  const put=(x,n)=>{for(let i=n-1;i>=0;i--)bits.push(x>>>i&1);};
  put(4,4);put(data.length,v<10?8:16);data.forEach(b=>put(b,8));
  put(0,Math.min(4,cap*8-bits.length));put(0,(8-bits.length%8)%8);
  const cw=[];for(let i=0;i<bits.length;i+=8)cw.push(parseInt(bits.slice(i,i+8).join(''),2));
  for(let p=0xEC;cw.length<cap;p^=0xEC^0x11)cw.push(p);

  /* Reed-Solomon */
  const mul=(x,y)=>{let z=0;for(let i=7;i>=0;i--){z=z<<1^(z>>>7)*0x11D;z^=(y>>>i&1)*x;}return z;};
  const deg=QR_EC[v],gen=new Uint8Array(deg);gen[deg-1]=1;
  for(let i=0,root=1;i<deg;i++,root=mul(root,2))for(let j=0;j<deg;j++){gen[j]=mul(gen[j],root);if(j+1<deg)gen[j]^=gen[j+1];}
  const rem=d=>{const r=new Array(deg).fill(0);for(const b of d){const f=b^r.shift();r.push(0);gen.forEach((g,i)=>r[i]^=mul(g,f));}return r;};
  const nb=QR_BL[v],total=raw(v),short=nb-total%nb,len=Math.floor(total/nb),blocks=[];
  for(let i=0,k=0;i<nb;i++){const d=cw.slice(k,k+len-deg+(i<short?0:1));k+=d.length;const e=rem(d);if(i<short)d.push(null);blocks.push(d.concat(e));}
  const all=[];for(let i=0;i<blocks[0].length;i++)blocks.forEach(b=>{if(b[i]!==null)all.push(b[i]);});

  /* Muster */
  const n=v*4+17,M=Array.from({length:n},()=>new Array(n).fill(false)),F=Array.from({length:n},()=>new Array(n).fill(false));
  const set=(x,y,d)=>{if(x>=0&&y>=0&&x<n&&y<n){M[y][x]=!!d;F[y][x]=true;}};
  for(let i=0;i<n;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
  [[3,3],[n-4,3],[3,n-4]].forEach(([cx,cy])=>{for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4);}});
  if(v>1){
    const a=Math.floor(v/7)+2,step=Math.ceil((v*4+4)/(a*2-2))*2,pos=[6];
    for(let p=n-7;pos.length<a;p-=step)pos.splice(1,0,p);
    pos.forEach((x,i)=>pos.forEach((y,j)=>{if((i===0&&j===0)||(i===0&&j===a-1)||(i===a-1&&j===0))return;
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(x+dx,y+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);}));
  }
  const format=m=>{
    let r=m;for(let i=0;i<10;i++)r=r<<1^(r>>>9)*0x537;
    const b=(m<<10|r)^0x5412,g=i=>b>>>i&1;
    for(let i=0;i<=5;i++)set(8,i,g(i));set(8,7,g(6));set(8,8,g(7));set(7,8,g(8));for(let i=9;i<15;i++)set(14-i,8,g(i));
    for(let i=0;i<8;i++)set(n-1-i,8,g(i));for(let i=8;i<15;i++)set(8,n-15+i,g(i));set(8,n-8,1);
  };
  format(0);
  if(v>=7){let r=v;for(let i=0;i<12;i++)r=r<<1^(r>>>11)*0x1F25;const b=v<<12|r;
    for(let i=0;i<18;i++){const a=n-11+i%3,c=Math.floor(i/3);set(a,c,b>>>i&1);set(c,a,b>>>i&1);}}
  let k=0;
  for(let r=n-1;r>=1;r-=2){if(r===6)r=5;for(let q=0;q<n;q++)for(let j=0;j<2;j++){
    const x=r-j,y=(r+1&2)===0?n-1-q:q;if(!F[y][x]&&k<all.length*8){M[y][x]=!!(all[k>>>3]>>>(7-(k&7))&1);k++;}}}

  /* Maske mit geringster Strafe */
  const MASK=[(x,y)=>(x+y)%2,(x,y)=>y%2,x=>x%3,(x,y)=>(x+y)%3,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2,
    (x,y)=>x*y%2+x*y%3,(x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2];
  const flip=m=>{for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(!F[y][x]&&MASK[m](x,y)===0)M[y][x]=!M[y][x];};
  const score=()=>{
    let s=0,dark=0;const P='10111010000',Q='00001011101';
    for(let i=0;i<n;i++){
      const row=M[i].map(Number).join(''),col=M.map(r=>+r[i]).join('');
      for(const l of [row,col]){
        for(const g of l.match(/0+|1+/g))if(g.length>=5)s+=g.length-2;
        for(let j=0;j+11<=l.length;j++){const w=l.substr(j,11);if(w===P||w===Q)s+=40;}
      }
      for(const c of row)dark+=+c;
    }
    for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++)if(M[y][x]===M[y][x+1]&&M[y][x]===M[y+1][x]&&M[y][x]===M[y+1][x+1])s+=3;
    return s+Math.floor(Math.abs(dark*20-n*n*10)/(n*n))*10;
  };
  let best=0,min=Infinity;
  for(let m=0;m<8;m++){format(m);flip(m);const s=score();if(s<min){min=s;best=m;}flip(m);}
  format(best);flip(best);
  return M;
}
function qrSVG(text){
  const M=qrMatrix(text),n=M.length;let d='';
  M.forEach((r,y)=>r.forEach((on,x)=>{if(on)d+=`M${x+4} ${y+4}h1v1h-1z`;}));
  return `<svg class="qr" viewBox="0 0 ${n+8} ${n+8}" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#0a1a14"/></svg>`;
}
