// Shared engine: room (listener view, banded walls, sphere volumes) + arrangement + editor. Theme in window.TH.
(function(){
const TH=window.TH, tape=TH.colors;
const regs={vox:[[12,232]],kick:[[0,257]],bass:[[12,257]],snare:[[0,257]],hat:[[0,257]],bvl:[[52,82],[122,152],[192,232]],bvr:[[52,82],[122,152],[192,232]],gtr:[[12,232]],swell:[[0,12],[82,122],[152,192],[232,257]],pad:[[52,82],[122,257]]};
const T=257,order=[...VOL].sort((a,b)=>a.ch-b.ch);
const names=document.getElementById('names'),lanes=document.getElementById('lanes');
if(names){names.innerHTML='<div class="hd">Instruments</div>'+order.map(i=>`<div class="${i.id==='vox'?'sel':''}"><i style="background:${tape[i.cat]}"></i>${i.name}</div>`).join('')+'<div class="addrow">+ Add instrument</div>';
lanes.innerHTML='<div class="ruler">'+[0,30,60,90,120,150,180,210].map(t=>`<span style="left:${t/T*100}%">${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}</span>`).join('')+'</div>'+order.map(i=>`<div class="lane ${i.id==='vox'?'sel':''}">${regs[i.id].map(([a,b])=>`<b style="left:${a/T*100}%;width:${(b-a)/T*100}%;background:${tape[i.cat]}"></b>`).join('')}</div>`).join('')+`<div class="ph" style="left:${102/T*100}%"></div>`;}
// room
const o=TH.room, W=o.W,H=o.H, cx=(o.x0+o.x1)/2, ey=o.y1-o.eye*(o.y1-o.y0);
const P=(X,Yn,Z)=>{const fx=cx+X*(o.x1-o.x0)/2,fy=o.y1-Yn*(o.y1-o.y0),s=1-o.K*Z;return [cx+(fx-cx)*s,ey+(fy-ey)*s]};
const poly=(p,f,ex='')=>`<polygon points="${p.map(q=>q.join(',')).join(' ')}" fill="${f}" ${ex}/>`;
const ln=(a,b,ex)=>`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${ex}/>`;
let g='<defs><filter id="blur"><feGaussianBlur stdDeviation="7"/></filter>';
Object.entries(tape).forEach(([k,c])=>{g+=TH.grad(k,c)});g+=(o.extraDefs||'')+'</defs>';
g+=poly([P(-1,1,0),P(1,1,0),P(1,1,1),P(-1,1,1)],o.ceil);
g+=poly([P(-1,0,0),P(1,0,0),P(1,0,1),P(-1,0,1)],o.floor);
MOCK.bands.forEach((b,i)=>{const t=1-i/6,bt=1-(i+1)/6,f=o.band(i);
 g+=poly([P(-1,t,0),P(-1,t,1),P(-1,bt,1),P(-1,bt,0)],f.side)+poly([P(1,t,0),P(1,t,1),P(1,bt,1),P(1,bt,0)],f.side2||f.side)+poly([P(-1,t,1),P(1,t,1),P(1,bt,1),P(-1,bt,1)],f.back);});
for(let k=1;k<6;k++){const y=k/6;g+=ln(P(-1,y,0),P(-1,y,1),o.line)+ln(P(-1,y,1),P(1,y,1),o.line)+ln(P(1,y,1),P(1,y,0),o.line);}
[1/3,2/3].forEach(z=>g+=ln(P(-1,0,z),P(1,0,z),o.line));g+=ln(P(0,0,0),P(0,0,1),o.line);
if(o.edge)['-1,0,0|-1,0,1','1,0,0|1,0,1','-1,1,0|-1,1,1','1,1,0|1,1,1','-1,0,1|1,0,1','-1,1,1|1,1,1','-1,0,1|-1,1,1','1,0,1|1,1,1'].forEach(e=>{const [a,b]=e.split('|').map(t=>t.split(',').map(Number));g+=ln(P(...a),P(...b),o.edge)});
MOCK.bands.forEach((b,i)=>{const y=P(-1,1-(i+.5)/6,0)[1];g+=o.label(b,y,o.x0-12,o.x1+12)});
[...VOL].sort((a,b)=>DEPTHZ[b.depth]-DEPTHZ[a.depth]).forEach(it=>{const z=DEPTHZ[it.depth],s=1-o.K*z,
 a=P((it.pan-it.w)/100*.95,it.hi/6,z),b=P((it.pan+it.w)/100*.95,it.lo/6,z),f=P(it.pan/100*.95,0,z);
 const c=tape[it.cat],x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,rx=(b[0]-a[0])/2*1.08,ry=(b[1]-a[1])/2*1.08,sel=it.id==='vox';
 g+=`<ellipse cx="${f[0]}" cy="${f[1]}" rx="${rx*.9}" ry="${7+6*s}" fill="${o.shadow||c}" fill-opacity="${o.shadowOp||.35}" filter="url(#blur)"/>`;
 g+=TH.sphere(it,c,x,y,rx,ry,s,sel);
});
const svg=document.getElementById('room');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=g;
})();
