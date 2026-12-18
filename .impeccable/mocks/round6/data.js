// Shared mock data: Song 1 "Dreams" (Fleetwood Mac) diagrammed by a student. Demonstration content.
window.MOCK = {
  bands: [
    { name: 'Highs', hz: '6–20 kHz', good: 'Airy', bad: 'Piercing' },
    { name: 'Hi-Mids', hz: '2–6 kHz', good: 'Presence', bad: 'Harsh' },
    { name: 'Mids', hz: '500 Hz–2 kHz', good: 'Full', bad: 'Boxy' },
    { name: 'Low-Mids', hz: '250–500 Hz', good: 'Warm', bad: 'Muddy' },
    { name: 'Lows', hz: '60–250 Hz', good: 'Punch', bad: 'Boomy' },
    { name: 'Sub', hz: '20–60 Hz', good: 'Rumble', bad: '' },
  ],
  // y: 0 (bottom of Sub) .. 6 (top of Highs), band units. depth: F / M / B(ack)
  inst: [
    { id: 'vox', name: 'Lead Vocal', cat: 'vocals', pan: 0, y: 3.62, depth: 'F', ch: 1 },
    { id: 'kick', name: 'Kick', cat: 'drums', pan: 0, y: 1.72, depth: 'F', ch: 2 },
    { id: 'bass', name: 'Bass', cat: 'bass', pan: 0, y: 0.72, depth: 'F', ch: 3 },
    { id: 'snare', name: 'Snare', cat: 'drums', pan: 22, y: 3.15, depth: 'M', ch: 4 },
    { id: 'hat', name: 'Hi-Hat', cat: 'drums', pan: 34, y: 5.45, depth: 'M', ch: 5 },
    { id: 'bvl', name: 'Backing Vox L', cat: 'vocals', pan: -46, y: 4.35, depth: 'M', ch: 6 },
    { id: 'bvr', name: 'Backing Vox R', cat: 'vocals', pan: 46, y: 4.35, depth: 'M', ch: 7 },
    { id: 'gtr', name: 'Rhythm Guitar', cat: 'guitars', pan: -64, y: 2.85, depth: 'M', ch: 8 },
    { id: 'swell', name: 'Guitar Swells', cat: 'guitars', pan: 70, y: 3.9, depth: 'B', ch: 9 },
    { id: 'organ', name: 'Organ Pad', cat: 'keys', pan: -22, y: 2.35, depth: 'B', ch: 10 },
  ],
  selected: 'vox',
};
window.panLabel = p => p === 0 ? 'C' : (p < 0 ? 'L' + (-p) : 'R' + p);
window.depthLabel = d => ({ F: 'Front', M: 'Middle', B: 'Back' })[d];
/* drawRoom(svgEl, o): o.w,o.h, o.padL,o.padR,o.padT,o.padB, o.bandFill(i), o.bandStroke, o.leftLabel(b,i,x,y,h), o.rightLabel(...), o.mark(inst,x,y,r,isSel) -> svg string, o.grid(x0,x1,y0,y1) */
window.drawRoom = function (svg, o) {
  const B = MOCK.bands, x0 = o.padL, x1 = o.w - o.padR, y0 = o.padT, y1 = o.h - o.padB;
  const bh = (y1 - y0) / B.length; let s = '';
  B.forEach((b, i) => {
    const y = y0 + i * bh;
    s += `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${bh}" fill="${o.bandFill(i)}" ${o.bandStroke ? `stroke="${o.bandStroke}"` : ''}/>`;
    s += o.leftLabel(b, i, x0, y, bh) + o.rightLabel(b, i, x1, y, bh);
  });
  if (o.grid) s += o.grid(x0, x1, y0, y1);
  const order = { B: 0, M: 1, F: 2 };
  [...MOCK.inst].sort((a, b) => order[a.depth] - order[b.depth] || (a.id === MOCK.selected) - (b.id === MOCK.selected)).forEach(it => {
    const x = (x0 + x1) / 2 + it.pan / 100 * (x1 - x0) / 2 * 0.92;
    const y = y1 - it.y * bh;
    const r = { F: o.rF || 24, M: o.rM || 17, B: o.rB || 12 }[it.depth];
    s += o.mark(it, x, y, r, it.id === MOCK.selected);
  });
  svg.setAttribute('viewBox', `0 0 ${o.w} ${o.h}`);
  svg.innerHTML = s;
};
