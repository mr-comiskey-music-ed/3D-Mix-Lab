// Instruments as sound volumes: pan centre ± spread (w, pan units), frequency range lo..hi (band units 0–6), depth.
window.VOL = [
  { id:'pad',   name:'Organ Pad',     cat:'keys',    pan:0,   w:92, lo:1.9, hi:3.9, depth:'B', ch:10 },
  { id:'swell', name:'Guitar Swells', cat:'guitars', pan:58,  w:36, lo:2.9, hi:5.0, depth:'B', ch:9 },
  { id:'gtr',   name:'Rhythm Guitar', cat:'guitars', pan:-56, w:34, lo:2.0, hi:4.3, depth:'M', ch:8 },
  { id:'bvl',   name:'Backing Vox L', cat:'vocals',  pan:-38, w:20, lo:3.1, hi:4.9, depth:'M', ch:6 },
  { id:'bvr',   name:'Backing Vox R', cat:'vocals',  pan:38,  w:20, lo:3.1, hi:4.9, depth:'M', ch:7 },
  { id:'hat',   name:'Hi-Hat',        cat:'drums',   pan:30,  w:18, lo:4.5, hi:5.9, depth:'M', ch:5 },
  { id:'snare', name:'Snare',         cat:'drums',   pan:8,   w:19, lo:2.3, hi:4.4, depth:'M', ch:4 },
  { id:'bass',  name:'Bass',          cat:'bass',    pan:0,   w:30, lo:0.3, hi:2.4, depth:'F', ch:3 },
  { id:'kick',  name:'Kick',          cat:'drums',   pan:0,   w:17, lo:0.5, hi:1.9, depth:'F', ch:2 },
  { id:'vox',   name:'Lead Vocal',    cat:'vocals',  pan:0,   w:19, lo:2.8, hi:4.8, depth:'F', ch:1 },
];
window.DEPTHZ = { F:0.12, M:0.48, B:0.82 };
/* o: W,H, x0,x1,y0,y1 (front frame), K (shrink at back), eye (0..1 height of eye level),
   back, left, right, floor, ceil (fills), edge (stroke), bandLine, bandLabels(fn), vol(it,box,sel) -> svg, defs */
window.drawVolRoom = function (svg, o) {
  const cx = (o.x0 + o.x1) / 2, ey = o.y1 - o.eye * (o.y1 - o.y0);
  const P = (X, Yn, Z) => { const fx = cx + X * (o.x1 - o.x0) / 2, fy = o.y1 - Yn * (o.y1 - o.y0), s = 1 - o.K * Z; return [cx + (fx - cx) * s, ey + (fy - ey) * s]; };
  const poly = (pts, f, ex = '') => `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="${f}" ${ex}/>`;
  const ln = (a, b, ex) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${ex}/>`;
  let g = o.defs || '';
  g += poly([P(-1,1,0),P(1,1,0),P(1,1,1),P(-1,1,1)], o.ceil);
  g += poly([P(-1,0,0),P(1,0,0),P(1,0,1),P(-1,0,1)], o.floor);
  g += poly([P(-1,0,0),P(-1,1,0),P(-1,1,1),P(-1,0,1)], o.left);
  g += poly([P(1,0,0),P(1,1,0),P(1,1,1),P(1,0,1)], o.right);
  g += poly([P(-1,0,1),P(1,0,1),P(1,1,1),P(-1,1,1)], o.back);
  for (let k = 1; k < 6; k++) { const y = k / 6; g += ln(P(-1,y,0),P(-1,y,1),o.bandLine) + ln(P(-1,y,1),P(1,y,1),o.bandLine) + ln(P(1,y,1),P(1,y,0),o.bandLine); }
  [1/3, 2/3].forEach(z => g += ln(P(-1,0,z),P(1,0,z),o.bandLine) + ln(P(-1,0,z),P(-1,1,z),o.bandLine) + ln(P(1,0,z),P(1,1,z),o.bandLine));
  g += ln(P(0,0,0),P(0,0,1),o.bandLine);
  ['-1,0,0|-1,0,1','1,0,0|1,0,1','-1,1,0|-1,1,1','1,1,0|1,1,1','-1,0,1|1,0,1','-1,1,1|1,1,1','-1,0,1|-1,1,1','1,0,1|1,1,1'].forEach(e => { const [a,b] = e.split('|').map(t => t.split(',').map(Number)); g += ln(P(...a),P(...b),o.edge); });
  if (o.bandLabels) g += o.bandLabels(P);
  const sorted = [...VOL].sort((a,b) => DEPTHZ[b.depth] - DEPTHZ[a.depth]);
  sorted.forEach(it => {
    const z = DEPTHZ[it.depth], a = P((it.pan - it.w) / 100 * .95, it.hi / 6, z), b = P((it.pan + it.w) / 100 * .95, it.lo / 6, z), f = P(it.pan/100*.95, 0, z);
    g += o.vol(it, { x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1], fx: f[0], fy: f[1], s: 1 - o.K * z }, it.id === 'vox');
  });
  svg.setAttribute('viewBox', `0 0 ${o.W} ${o.H}`); svg.innerHTML = g;
};
