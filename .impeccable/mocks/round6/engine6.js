// Round 6: cobalt/sunflower Sticker room. Depth-blurred box, squircle bubbles, reverb trails,
// arrangement-aware inactive bubbles, labels on top that dodge each other and tint when behind.
(function(){
const P0=window.PAL, tape=window.TC, T=257, NOW=102;
const regs={vox:[[12,232]],kick:[[0,257]],bass:[[12,257]],snare:[[0,257]],hat:[[0,257]],bvl:[[52,82],[122,152],[192,232]],bvr:[[52,82],[122,152],[192,232]],gtr:[[12,232]],swell:[[0,12],[82,122],[152,192],[232,257]],pad:[[52,82],[122,257]]};
const FX=Object.assign({gtr:{sat:65},kick:{sat:20},vox:{rev:55},bvl:{rev:40},bvr:{rev:40},swell:{rev:80},pad:{rev:60},snare:{rev:30}},window.FXOVR||{});
const SELID=window.SEL||'vox';const active=id=>regs[id].some(([a,b])=>NOW>=a&&NOW<b);
const order=[...VOL].sort((a,b)=>a.ch-b.ch);
// arrangement
document.getElementById('names').innerHTML='<div class="hd">Instruments</div>'+order.map(i=>`<div class="${i.id===SELID?'sel':''} ${active(i.id)?'':'off'}"><i style="background:${tape[i.cat]}"></i>${i.name}</div>`).join('')+'<div class="addrow">+ Add instrument</div>';
document.getElementById('lanes').innerHTML='<div class="ruler">'+[0,30,60,90,120,150,180,210].map(t=>`<span style="left:${t/T*100}%">${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}</span>`).join('')+'</div>'+order.map(i=>`<div class="lane ${i.id===SELID?'sel':''}">${regs[i.id].map(([a,b])=>`<b style="left:${a/T*100}%;width:${(b-a)/T*100}%;background:${tape[i.cat]}"></b>`).join('')}</div>`).join('')+`<div class="ph" style="left:${NOW/T*100}%"></div>`;
// room
const W=1000,H=500,x0=128,x1=872,y0=10,y1=490,K=.34,eye=.52,cx=(x0+x1)/2,ey=y1-eye*(y1-y0),V=[cx,ey];
const sc=z=>1-K*z;
const P=(X,Yn,Z)=>{const fx=cx+X*(x1-x0)/2,fy=y1-Yn*(y1-y0),s=sc(Z);return [cx+(fx-cx)*s,ey+(fy-ey)*s]};
const pts=a=>a.map(p=>p.join(',')).join(' ');
const ink=P0.ink;const R=Object.assign({floor:P0.floor,ceil:'#fbfbfd',side:i=>i%2?'#ececf2':'#f2f2f6',back:'#fff',grid:ink,gridOp:.1,edge:ink,edgeOp:1},window.ROOM||{});
let defs='<defs>';[0,1,2,3,4,5,6,7,8].forEach(i=>defs+=`<filter id="b${i}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${i*1.6}"/></filter>`);
Object.entries(tape).forEach(([k,c])=>defs+=`<radialGradient id="g-${k}" cx="36%" cy="30%" r="80%"><stop offset="0" stop-color="${c}" stop-opacity=".74"/><stop offset="1" stop-color="${c}" stop-opacity=".92"/></radialGradient>`);
[0,1,2,3,4,5,6,7,8].forEach(i=>defs+=`<filter id="r${i}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${i*.8}"/></filter>`);defs+='</defs>';
let room='',edges='';const SL=30;for(let k=0;k<SL;k++)defs=defs.replace('</defs>',`<filter id="s${k}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${(3.5*k/SL).toFixed(2)}"/></filter></defs>`);
for(let k=SL-1;k>=0;k--){const za=k/SL,zb=Math.min(1,(k+1)/SL+.012),bl=k;let s='';
 s+=`<polygon points="${pts([P(-1,0,za),P(1,0,za),P(1,0,zb),P(-1,0,zb)])}" fill="${R.floor}"/>`;
 s+=`<polygon points="${pts([P(-1,1,za),P(1,1,za),P(1,1,zb),P(-1,1,zb)])}" fill="${R.ceil}"/>`;
 MOCK.bands.forEach((b,i)=>{const t=1-i/6,bt=1-(i+1)/6,f=R.side(i);
  s+=`<polygon points="${pts([P(-1,t,za),P(-1,t,zb),P(-1,bt,zb),P(-1,bt,za)])}" fill="${f}"/><polygon points="${pts([P(1,t,za),P(1,t,zb),P(1,bt,zb),P(1,bt,za)])}" fill="${f}"/>`;});
 for(let j=1;j<6;j++){const y=j/6;s+=`<line x1="${P(-1,y,za)[0]}" y1="${P(-1,y,za)[1]}" x2="${P(-1,y,zb)[0]}" y2="${P(-1,y,zb)[1]}" stroke="${R.grid}" stroke-opacity="${R.gridOp}"/><line x1="${P(1,y,za)[0]}" y1="${P(1,y,za)[1]}" x2="${P(1,y,zb)[0]}" y2="${P(1,y,zb)[1]}" stroke="${R.grid}" stroke-opacity="${R.gridOp}"/>`;}
 if((k+1)%5===0)s+=`<line x1="${P(-1,0,(k+1)/SL)[0]}" y1="${P(-1,0,(k+1)/SL)[1]}" x2="${P(1,0,(k+1)/SL)[0]}" y2="${P(1,0,(k+1)/SL)[1]}" stroke="${R.grid}" stroke-opacity="${R.gridOp*1.2}"/>`;
 let e='';[[-1,0],[1,0],[-1,1],[1,1]].forEach(([X,Y])=>{const a=P(X,Y,za),b=P(X,Y,zb);e+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${R.edge}" stroke-opacity="${R.edgeOp}" stroke-width="2.5" stroke-linecap="round"/>`});
 room+=bl?`<g filter="url(#s${bl})">${s}</g>`:s;
 edges=(bl?`<g filter="url(#s${bl})">${e}</g>`:e)+edges;}
room+=edges;
// back wall (blurriest)
let bw=`<polygon points="${pts([P(-1,0,1),P(1,0,1),P(1,1,1),P(-1,1,1)])}" fill="${R.back}"/>`;
for(let j=1;j<6;j++){const y=j/6;bw+=`<line x1="${P(-1,y,1)[0]}" y1="${P(-1,y,1)[1]}" x2="${P(1,y,1)[0]}" y2="${P(1,y,1)[1]}" stroke="${R.grid}" stroke-opacity="${R.gridOp*1.2}"/>`;}
room=`<g filter="url(#s29)">${bw}</g>`+room+`<g filter="url(#s29)"><polygon points="${pts([P(-1,0,1),P(1,0,1),P(1,1,1),P(-1,1,1)])}" fill="none" stroke="${R.edge}" stroke-opacity="${R.edgeOp}" stroke-width="2.5"/></g>`;
let lab='';MOCK.bands.forEach((b,i)=>{const y=P(-1,1-(i+.5)/6,0)[1];lab+=`<text x="${x0-12}" y="${y-1}" text-anchor="end" font-family="Rubik" font-weight="700" font-size="15" fill="${ink}">${b.name}</text><text x="${x0-12}" y="${y+14}" text-anchor="end" font-family="Rubik" font-size="11.5" fill="#5d5a6b">${b.hz}</text><text x="${x1+12}" y="${y-1}" font-family="Rubik" font-weight="700" font-size="13.5" fill="${ink}">${b.good}</text>`+(b.bad?`<text x="${x1+12}" y="${y+14}" font-family="Rubik" font-size="12" fill="#5d5a6b">vs. ${b.bad}</text>`:'')});
// bubbles
const N=3.4;
const sq=(x,y,rx,ry,spike,seed)=>{let d='',m=72;for(let i=0;i<=m;i++){const t=i/m*2*Math.PI,c=Math.cos(t),s=Math.sin(t);let k=1;if(spike){const r=Math.sin(seed*13.1+i*7.7)*.5+.5;k=i%2?1+spike*(.07+.06*r):1-spike*.02;}
 d+=(i?'L':'M')+(x+rx*k*Math.sign(c)*Math.pow(Math.abs(c),2/N)).toFixed(1)+' '+(y+ry*k*Math.sign(s)*Math.pow(Math.abs(s),2/N)).toFixed(1);}return d+'Z'};
const SRC=VOL.map(it=>Object.assign({},it,(window.MINE||{})[it.id]||{}));const box=it=>{const z=DEPTHZ[it.depth],a=P((it.pan-it.w)/100*.95,it.hi/6,z),b=P((it.pan+it.w)/100*.95,it.lo/6,z);return {z,x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,rx:(b[0]-a[0])/2*1.03,ry:(b[1]-a[1])/2*1.03}};
const B=[...SRC].map(it=>{const z=DEPTHZ[it.depth],a=P((it.pan-it.w)/100*.95,it.hi/6,z),b=P((it.pan+it.w)/100*.95,it.lo/6,z);
 return {it,z,x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,rx:(b[0]-a[0])/2*1.03,ry:(b[1]-a[1])/2*1.03,on:active(it.id),c:tape[it.cat],f:FX[it.id]||{}}}).sort((a,b)=>b.z-a.z);B.forEach((o,i)=>o.idx=i);
let bub='';
B.forEach((o,idx)=>{const {it,x,y,rx,ry,c,f,z}=o,sel=it.id===SELID,id='q'+idx;
 const shadowP=P(it.pan/100*.95,0,z);
 bub+=`<ellipse cx="${shadowP[0]}" cy="${shadowP[1]}" rx="${rx*.85}" ry="${7+5*sc(z)}" fill="${ink}" fill-opacity="${o.on?.28:.04}" filter="url(#b4)"/>`;
 if(!o.on){bub+=`<path d="${sq(x,y,rx,ry,0,0)}" fill="#b8bccb" fill-opacity=".06" stroke="#8d92a6" stroke-opacity=".28" stroke-width="1.4" stroke-dasharray="5 4"/>`;return;}
 // reverb trail: blurred copies receding toward the back wall
 if(f.rev){const zEnd=Math.min(1,z+f.rev/100*(1-z)),n=Math.max(2,Math.round(f.rev/14));
  for(let j=n;j>=1;j--){const zz=z+(zEnd-z)*j/n,k=sc(zz)/sc(z),grow=1+.32*j/n,px=V[0]+(x-V[0])*k,py=V[1]+(y-V[1])*k-ry*.5*j/n*(f.rev/100);
   bub+=`<path d="${sq(px,py,rx*k*grow,ry*k*grow,0,0)}" fill="${c}" fill-opacity="${.34-.18*j/n}" filter="url(#b${Math.min(8,2+Math.round(6*j/n))})"/>`;}}
 const shape=sq(x,y,rx,ry,f.sat?f.sat/100:0,it.ch),blur=z>.7?'filter="url(#r1)"':'';
 bub+=`<g ${blur}><clipPath id="${id}"><path d="${shape}"/></clipPath><path d="${shape}" fill="url(#g-${it.cat})" stroke="${ink}" stroke-width="${sel?4:2.2}" stroke-linejoin="round"/>`;
 bub+=`<g clip-path="url(#${id})" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.1"><path d="${sq(x,y,rx*.38,ry,0,0)}"/><path d="${sq(x,y,rx*.75,ry,0,0)}" stroke-opacity=".25"/><path d="M${x-rx} ${y} Q${x} ${y+ry*.35} ${x+rx} ${y}"/><path d="M${x-rx} ${y-ry*.5} Q${x} ${y-ry*.32} ${x+rx} ${y-ry*.5}" stroke-opacity=".25"/><path d="M${x-rx} ${y+ry*.5} Q${x} ${y+ry*.8} ${x+rx} ${y+ry*.5}" stroke-opacity=".25"/></g>`;
 if(f.sat){let d='';for(let j=0;j<40;j++){const a=Math.sin(j*12.9898+it.ch)*43758.5453%1,b=Math.sin(j*78.233+it.ch)*12345.678%1;d+=`<rect x="${x+a*rx*.9}" y="${y+b*ry*.9}" width="2.2" height="2.2"/>`;}bub+=`<g clip-path="url(#${id})" fill="${ink}" fill-opacity=".35">${d}</g>`;}
 bub+=`<ellipse cx="${x-rx*.42}" cy="${y-ry*.55}" rx="${rx*.18}" ry="${ry*.09}" fill="#fff" fill-opacity=".85" transform="rotate(-18 ${x-rx*.42} ${y-ry*.55})"/></g>`;
 if(sel)[[x-rx,y],[x+rx,y],[x,y-ry],[x,y+ry]].forEach(([hx,hy])=>bub+=`<rect x="${hx-6}" y="${hy-6}" width="12" height="12" rx="3" fill="#fff" stroke="${ink}" stroke-width="2.2"/>`);
});
// labels: front first keep their spot; others dodge; behind-a-bubble labels take that bubble's tint
const inside=(o,px,py)=>{const u=(px-o.x)/o.rx,v=(py-o.y)/o.ry;return Math.pow(Math.abs(u),N)+Math.pow(Math.abs(v),N)<=1};
const placed=[];let lb='';
[...B].sort((a,b)=>(b.on-a.on)||b.idx-a.idx).forEach(o=>{const fs=Math.max(11.5,14*sc(o.z)),w=o.it.name.length*fs*.6+16,h=fs*1.7;
 const free=(X,Y)=>!placed.some(p=>Math.abs(p.x-X)<(p.w+w)/2+3&&Math.abs(p.y-Y)<(p.h+h)/2+2);
 const covered=(X,Y)=>B.some(q=>q.idx>o.idx&&q.on&&[[X-w/2,Y],[X+w/2,Y],[X,Y-h/2],[X,Y+h/2],[X,Y]].some(([a,b])=>inside(q,a,b)));
 let pos=null;
 if(o.on&&covered(o.x,o.y)){const g=[];for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++)g.push([i/10,j/10]);g.sort((a,b)=>Math.hypot(a[0],a[1])-Math.hypot(b[0],b[1]));
  for(const [u,v] of g){const X=o.x+u*o.rx,Y=o.y+v*o.ry;if(inside(o,X,Y)&&!covered(X,Y)&&free(X,Y)){pos=[X,Y];break;}}}
 const cand=[[0,0],[0,-1],[0,1],[0,-2],[0,2],[-.6,0],[.6,0],[-.6,-1],[.6,-1],[-.6,1],[.6,1]];
 if(!pos)for(const [dx,dy] of cand){const X=o.x+dx*w,Y=o.y+dy*(h+3);if(free(X,Y)){pos=[X,Y];break;}}
 if(!pos)pos=[o.x,o.y];placed.push({x:pos[0],y:pos[1],w,h});
 const front=B.filter(q=>q.idx>o.idx&&q.on&&inside(q,pos[0],pos[1])).sort((a,b)=>b.idx-a.idx)[0];
 const fill=!o.on?'#eef0f5':front?`color-mix(in srgb, ${front.c} 32%, white)`:'#fff';
 const col=o.on?ink:'#7c8197';
 lb+=`<g opacity="${o.on?1:.45}"><rect x="${pos[0]-w/2}" y="${pos[1]-h/2}" width="${w}" height="${h}" rx="${h/2}" fill="${fill}" stroke="${o.on?ink:'#9aa0b4'}" stroke-opacity="${o.on?1:.35}" stroke-width="${front?1.4:1.8}" ${front||!o.on?'stroke-dasharray="3 2"':''}/><text x="${pos[0]}" y="${pos[1]+fs*.35}" text-anchor="middle" font-family="Rubik" font-weight="700" font-size="${fs}" fill="${col}">${o.it.name}</text></g>`;
});
const svg=document.getElementById('room');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);let ans='';if(window.SHOWANS){VOL.forEach(it=>{const m=B.find(o=>o.it.id===it.id);if(!m||!m.on)return;const a=box(it);const moved=Math.hypot(a.x-m.x,a.y-m.y)>8||Math.abs(a.rx-m.rx)>6||Math.abs(a.ry-m.ry)>6;if(!moved&&!window.ANSONLY)return;
 if(window.ANSONLY){return;}
 ans+=`<path d="${sq(a.x,a.y,a.rx,a.ry,0,0)}" fill="${m.c}" fill-opacity=".10" stroke="${ink}" stroke-width="2.2" stroke-dasharray="7 5"/>`;
 const dx=a.x-m.x,dy=a.y-m.y,L=Math.hypot(dx,dy);if(L>24){const ux=dx/L,uy=dy/L,sx=m.x+ux*10,sy=m.y+uy*10,ex=a.x-ux*12,ey2=a.y-uy*12;ans+=`<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey2}" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M${ex+ux*9} ${ey2+uy*9} L${ex-uy*6} ${ey2+ux*6} L${ex+uy*6} ${ey2-ux*6}Z" fill="${ink}"/>`;}});}
svg.innerHTML=defs+room+lab+bub+ans+lb;
})();
