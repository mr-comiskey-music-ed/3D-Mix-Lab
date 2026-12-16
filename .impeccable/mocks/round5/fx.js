// Squircle sticker bubbles with meridian lines, saturation spikes, reverb mist. Uses window.PAL.
(function(){
const FX={gtr:{sat:65},kick:{sat:20},vox:{rev:55},bvl:{rev:40},bvr:{rev:40},swell:{rev:85},pad:{rev:60}};
const VP=[500,490-.52*480];
const N=3.4;
const sq=(cx,cy,rx,ry,spike,seed)=>{let d='',m=72;for(let i=0;i<=m;i++){const t=i/m*2*Math.PI,c=Math.cos(t),s=Math.sin(t);
 let k=1;if(spike){const r=Math.sin(seed*13.1+i*7.7)*.5+.5;k=i%2?1+spike*(.07+.06*r):1-spike*.02;}
 const x=cx+rx*k*Math.sign(c)*Math.pow(Math.abs(c),2/N),y=cy+ry*k*Math.sign(s)*Math.pow(Math.abs(s),2/N);d+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);}return d+'Z'};
let n=0;
window.STICKER=(it,c,x,y,rx,ry,s,sel)=>{const P=window.PAL,f=FX[it.id]||{},id='c'+(n++);rx*=.95;ry*=.95;
 let g='';
 if(f.rev){const k=f.rev/100;for(let j=4;j>=1;j--){const t=j/4,mx=x+(VP[0]-x)*t*.28,my=y-ry*(.55+t*1.5*k),r=rx*(.7-t*.2);
  g+=`<ellipse cx="${mx}" cy="${my}" rx="${r}" ry="${r*.42}" fill="${P.mist}" fill-opacity="${(.85-t*.15)*k+.15}" stroke="${P.ink}" stroke-opacity=".12" stroke-dasharray="3 5" filter="url(#mist)"/>`;}}
 const shape=sq(x,y,rx,ry,f.sat?f.sat/100:0,it.ch);
 g+=`<clipPath id="${id}"><path d="${shape}"/></clipPath><path d="${shape}" fill="url(#g-${it.cat})" stroke="${P.ink}" stroke-width="${sel?4:2.2}" stroke-linejoin="round"/>`;
 g+=`<g clip-path="url(#${id})" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.1"><path d="${sq(x,y,rx*.38,ry,0,0)}"/><path d="${sq(x,y,rx*.75,ry,0,0)}" stroke-opacity=".25"/><path d="M${x-rx} ${y} Q${x} ${y+ry*.35} ${x+rx} ${y}"/><path d="M${x-rx} ${y-ry*.5} Q${x} ${y-ry*.32} ${x+rx} ${y-ry*.5}" stroke-opacity=".25"/><path d="M${x-rx} ${y+ry*.5} Q${x} ${y+ry*.8} ${x+rx} ${y+ry*.5}" stroke-opacity=".25"/></g>`;
 if(f.sat){let d='';for(let j=0;j<40;j++){const a=Math.sin(j*12.9898+it.ch)*43758.5453%1,b=Math.sin(j*78.233+it.ch)*12345.678%1;d+=`<rect x="${x+a*rx*.9}" y="${y+b*ry*.9}" width="2.2" height="2.2"/>`;}g+=`<g clip-path="url(#${id})" fill="${P.ink}" fill-opacity=".35">${d}</g>`;}
 g+=`<ellipse cx="${x-rx*.42}" cy="${y-ry*.55}" rx="${rx*.18}" ry="${ry*.09}" fill="#fff" fill-opacity=".85" transform="rotate(-18 ${x-rx*.42} ${y-ry*.55})"/>`;
 const fs=Math.max(11.5,14*s),tw=it.name.length*fs*.6+16;
 if(sel)[[x-rx,y],[x+rx,y],[x,y-ry],[x,y+ry]].forEach(([hx,hy])=>g+=`<rect x="${hx-6}" y="${hy-6}" width="12" height="12" rx="3" fill="#fff" stroke="${P.ink}" stroke-width="2.2"/>`);
 g+=`<rect x="${x-tw/2}" y="${y-fs*.85}" width="${tw}" height="${fs*1.7}" rx="${fs*.85}" fill="#fff" stroke="${P.ink}" stroke-width="1.8"/><text x="${x}" y="${y+fs*.35}" text-anchor="middle" font-family="Rubik" font-weight="700" font-size="${fs}" fill="${P.ink}">${it.name}</text>`;
 return g;};
})();
