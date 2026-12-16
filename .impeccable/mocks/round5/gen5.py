PALS = [
 ('1-tomato-sky','Tomato & sky', dict(shell='#ff4b2b',accent='#7fd3ff',ink='#1a1220',soft='#ffd9d0',mist='#9aa9c4',nav='#ffe1da',pill='#ff8b74')),
 ('2-cobalt-sun','Cobalt & sunflower', dict(shell='#1f4fff',accent='#ffd23f',ink='#0f1533',soft='#dfe6ff',mist='#a3adc9',nav='#cdd8ff',pill='#6e8bff')),
 ('3-teal-coral','Teal & coral', dict(shell='#0e8a7d',accent='#ff7a59',ink='#0d1f1d',soft='#d4f1ec',mist='#9db8b4',nav='#c7ece6',pill='#4fb3a8')),
 ('4-pink-mint','Hot pink & mint', dict(shell='#ff3d8b',accent='#7ef2c8',ink='#22101a',soft='#ffdbe9',mist='#b3a7b8',nav='#ffe0ec',pill='#ff86b5')),
 ('5-tangerine-navy','Tangerine & navy', dict(shell='#ff8a00',accent='#1b2a6b',ink='#14182b',soft='#ffe6c7',mist='#a8b0c8',nav='#ffe9cc',pill='#ffb24d')),
]
for slug,name,p in PALS:
    floorTxt = '#fff' if slug.startswith('5') else p['ink']
    html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>3D Mix Lab — Sticker {name}</title>
<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@600;800&family=Rubik:wght@400;500;600;700&display=swap" rel="stylesheet"><style>
*{{box-sizing:border-box;margin:0}}body{{width:1366px;height:768px;overflow:hidden;display:grid;background:{p['shell']};color:{p['ink']};font:14px/1.4 Rubik,sans-serif;grid-template:58px 1fr 196px/1fr 318px;grid-template-areas:"hdr hdr" "room ed" "arr ed";gap:10px;padding:0 12px 12px}}
.hdr{{grid-area:hdr;display:flex;align-items:center;gap:18px;color:#fff;padding:0 4px}}.sp{{flex:1}}
.logo{{font:800 21px Unbounded;letter-spacing:-.02em}}.logo span{{color:{p['ink']}}}
nav{{display:flex;gap:2px}}nav a{{padding:6px 11px;border-radius:999px;font-weight:600;font-size:13.5px;color:{p['nav']}}}nav a.on{{background:#fff;color:{p['ink']}}}
.pills{{display:flex;gap:4px}}.pills span{{padding:4px 11px;font-size:12.5px;font-weight:600;border-radius:999px;color:#fff;border:2px solid {p['pill']}}}.pills .on{{background:{p['ink']};border-color:{p['ink']}}}
.card{{background:#fff;border-radius:20px;border:2.5px solid {p['ink']}}}
.roomw{{grid-area:room;padding:6px;min-height:0}}svg{{width:100%;height:100%;display:block}}
.ed{{grid-area:ed;padding:14px 16px;display:flex;flex-direction:column;gap:7px;overflow:hidden}}
.eh{{display:flex;align-items:center;gap:8px}}.eh h2{{font:800 17px Unbounded;letter-spacing:-.02em;flex:1}}
.ib{{width:30px;height:30px;border-radius:10px;border:2px solid {p['ink']};display:grid;place-items:center;font-weight:700;font-size:12px;background:#fff}}.ib.on{{background:{p['accent']};color:{'#fff' if slug.startswith('5') else p['ink']}}}
.sub{{font-size:12.5px;color:#5d5a6b;margin-top:-4px}}
.grp{{border-top:2px solid {p['ink']};padding-top:6px;display:grid;gap:5px}}.grp h3{{font:700 11px Rubik;text-transform:uppercase;letter-spacing:.07em;display:flex;justify-content:space-between}}.grp h3 small{{font-weight:500;text-transform:none;letter-spacing:0;color:#5d5a6b}}
.row{{display:grid;grid-template-columns:62px 1fr 78px;gap:8px;align-items:center;font-size:12.5px;font-weight:600}}.row input{{width:100%;accent-color:{p['shell']}}}.row output{{text-align:right;font-weight:500;font-size:12px}}
.guide{{position:relative;height:5px;margin:-3px 0 2px 70px;width:calc(100% - 156px);background:#eee;border-radius:3px}}.guide i{{position:absolute;left:30%;width:50%;top:0;bottom:0;background:{p['accent']};border-radius:3px;opacity:.8}}
.tog{{display:flex;align-items:center;gap:6px;font-size:12px;color:#5d5a6b}}.tog b{{width:26px;height:15px;border-radius:9px;background:{p['ink']};position:relative}}.tog b:after{{content:'';position:absolute;right:2px;top:2px;width:11px;height:11px;border-radius:50%;background:#fff}}
.nudge{{background:{p['soft']};border:2px solid {p['ink']};border-radius:14px;padding:8px 11px;font-size:12.5px;margin-top:auto}}
.notes{{font-size:12.5px;font-weight:600;text-decoration:underline;text-underline-offset:3px}}
.arr{{grid-area:arr;display:grid;grid-template-columns:150px 1fr;overflow:hidden;position:relative;padding-top:2px}}
.names div{{height:16px;display:flex;align-items:center;gap:7px;font-size:11.5px;font-weight:600;padding:0 12px;white-space:nowrap}}.names i{{width:9px;height:9px;border-radius:50%}}.names .hd{{height:20px;font-size:10.5px;color:#5d5a6b;text-transform:uppercase;letter-spacing:.05em}}.names .addrow{{opacity:.6}}
.names .sel,.lane.sel{{background:{p['soft']}}}
.lanes{{position:relative}}.ruler{{height:20px;position:relative;color:#5d5a6b}}.ruler span{{position:absolute;top:4px;font-size:10.5px;padding-left:4px}}
.lane{{height:16px;position:relative}}.lane b{{position:absolute;top:2px;bottom:2px;border:2px solid {p['ink']};border-radius:999px}}.ph{{position:absolute;top:0;bottom:0;width:3px;background:{p['shell']}}}
.tp{{position:absolute;right:12px;top:2px;display:flex;gap:8px;align-items:center;z-index:3;font-weight:600;font-size:13px}}.play{{width:22px;height:22px;border-radius:50%;background:{p['shell']};border:0;display:grid;place-items:center}}
</style></head><body>
<header class="hdr"><div class="logo">3D MIX <span>LAB</span></div><nav><a class="on">My 3 Songs</a><a>Diagram a Song</a><a>Challenges</a><a>Examples</a><a>Turn In</a></nav><div class="sp"></div><div class="pills"><span class="on">1 · Dreams</span><span>2</span><span>3</span></div><div class="pills"><span>Front</span><span>Bird's-Eye</span><span class="on">3D</span></div></header>
<div class="roomw card"><svg id="room"></svg></div>
<aside class="ed card">
 <div class="eh"><h2>Lead Vocal</h2><span class="ib" title="Mute">M</span><span class="ib on" title="Solo">S</span><span class="ib" title="Duplicate">⧉</span><span class="ib" title="Delete">✕</span></div>
 <div class="sub">Vocals · drag the bubble to move it, drag its handles to resize</div>
 <div class="grp"><h3>Where it sits</h3>
  <div class="row">Pan<input type="range" value="50"><output>Center</output></div>
  <div class="row">Height<input type="range" value="60"><output>Mids</output></div><div class="guide"><i></i></div>
  <div class="row">Depth<input type="range" value="14"><output>Front (loud)</output></div></div>
 <div class="grp"><h3>How big it is</h3>
  <div class="row">Width<input type="range" value="22"><output>Narrow</output></div>
  <div class="row">Range<input type="range" value="40"><output>2 bands</output></div></div>
 <div class="grp"><h3>Sound character<small>shows on the bubble</small></h3>
  <div class="row">Distortion<input type="range" value="0"><output>Clean</output></div>
  <div class="row">Reverb<input type="range" value="55"><output>Medium mist</output></div>
  <div class="tog"><b></b>Reverb pushes it further back</div></div>
 <span class="notes">+ Add a note</span>
 <div class="nudge"><b>Listen again:</b> Kick, Snare and Hi-Hat are in. Is there a tambourine or shaker in the chorus?</div>
</aside>
<section class="arr card"><div class="tp"><button class="play" aria-label="Play"><svg width="11" height="11" viewBox="0 0 14 14"><path d="M3 1.5v11l9-5.5z" fill="#fff"/></svg></button>1:42 / 4:17</div><div class="names" id="names"></div><div class="lanes" id="lanes"></div></section>
<script src="data.js"></script><script src="vol.js"></script>
<script>window.PAL={{ink:'{p['ink']}',mist:'{p['mist']}'}};</script><script src="fx.js"></script>
<script>window.TH={{colors:{{vocals:'#ff5aa5',drums:'#ffa12b',bass:'#8b6cf0',guitars:'#2fc77a',keys:'#2fb4ff'}},
grad:(k,c)=>`<radialGradient id="g-${{k}}" cx="36%" cy="30%" r="80%"><stop offset="0" stop-color="${{c}}" stop-opacity=".72"/><stop offset="1" stop-color="${{c}}" stop-opacity=".9"/></radialGradient>`,
room:{{W:1000,H:500,x0:128,x1:872,y0:10,y1:490,K:.32,eye:.52,extraDefs:'<filter id="mist" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5"/></filter>',
 ceil:'#fafafa',floor:'{p['accent']}',line:'stroke="{p['ink']}" stroke-opacity=".1"',edge:'stroke="{p['ink']}" stroke-width="2.5"',shadow:'{p['ink']}',shadowOp:.3,
 band:i=>({{back:i%2?'#f6f6f8':'#fff',side:i%2?'#ececf0':'#f1f1f4'}}),
 label:(b,y,xl,xr)=>`<text x="${{xl}}" y="${{y-1}}" text-anchor="end" font-family="Rubik" font-weight="700" font-size="15" fill="{p['ink']}">${{b.name}}</text><text x="${{xl}}" y="${{y+14}}" text-anchor="end" font-family="Rubik" font-size="11.5" fill="#5d5a6b">${{b.hz}}</text><text x="${{xr}}" y="${{y-1}}" font-family="Rubik" font-weight="700" font-size="13.5" fill="{p['ink']}">${{b.good}}</text>`+(b.bad?`<text x="${{xr}}" y="${{y+14}}" font-family="Rubik" font-size="12" fill="#5d5a6b">vs. ${{b.bad}}</text>`:'')}},
sphere:(...a)=>STICKER(...a)}};</script><script src="engine.js"></script></body></html>"""
    open(f'sticker-{slug}.html','w').write(html)
print('ok')
