import json
BASE_CSS = """
*{box-sizing:border-box;margin:0}body{width:1366px;height:768px;overflow:hidden;display:grid}
.hdr{display:flex;align-items:center;gap:20px;padding:0 18px;grid-area:hdr}.hdr .sp{flex:1}
nav{display:flex;gap:4px}nav a{padding:6px 11px;border-radius:6px;font-weight:600;font-size:13.5px}
.songs{display:flex;gap:6px}.views{display:flex}
.roomw{grid-area:room;min-height:0;padding:6px 10px}svg{width:100%;height:100%;display:block}
.ed{grid-area:ed;display:flex;flex-direction:column;gap:9px;padding:14px 16px;min-height:0;overflow:hidden}
.row{display:grid;grid-template-columns:48px 1fr 88px;gap:8px;align-items:center;font-size:12.5px;font-weight:600}.row input{width:100%}.row output{text-align:right;font-weight:500}
.arr{grid-area:arr;display:grid;grid-template-columns:160px 1fr;overflow:hidden;min-height:0;position:relative}
.names div{height:18px;display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;padding:0 10px;white-space:nowrap}
.names i{width:9px;height:9px;border-radius:50%;flex:none}.names .hd{height:22px;font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;font-weight:700}
.names .addrow{font-weight:500;opacity:.7}
.lanes{position:relative}.ruler{height:22px;position:relative}.ruler span{position:absolute;top:5px;font-size:10.5px;font-variant-numeric:tabular-nums;padding-left:4px}
.lane{height:18px;position:relative}.lane b{position:absolute;top:4px;bottom:4px;border-radius:3px}
.ph{position:absolute;top:0;bottom:0;width:2px}
.tp{display:flex;align-items:center;gap:10px;z-index:3}.tm{font-variant-numeric:tabular-nums;font-weight:600;font-size:13px}
.nudge{font-size:12.5px;line-height:1.4}
"""
ED = """<div class="edtitle">{title}</div><div class="edsub">Vocals · Front · Center</div>
<div class="row">Pan<input type="range" value="50"><output>Center</output></div>
<div class="row">Width<input type="range" value="18"><output>Narrow</output></div>
<div class="row">Range<input type="range" value="55"><output>L-Mids–Hi-Mids</output></div>
<div class="row">Depth<input type="range" value="12"><output>Front</output></div>
<div class="nudge"><b>Listen again:</b> Kick, Snare and Hi-Hat are in. Is there a tambourine or shaker in the chorus?</div>{extra}"""
NAV = '<nav><a class="on">My 3 Songs</a><a>Diagram a Song</a><a>Challenges</a><a>Examples</a><a>Turn In</a></nav>'
PLAY = '<button class="play" aria-label="Play"><svg width="12" height="12" viewBox="0 0 14 14"><path d="M3 1.5v11l9-5.5z" fill="{c}"/></svg></button>'
def page(t):
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>3D Mix Lab — {t['name']}</title>
<link href="https://fonts.googleapis.com/css2?{t['fonts']}&display=swap" rel="stylesheet"><style>{BASE_CSS}{t['css']}</style></head><body>
{t['html']}
<div class="roomw"><svg id="room"></svg></div>
<aside class="ed">{ED.format(title=t.get('edtitle','Lead Vocal'), extra=t.get('edextra',''))}</aside>
<section class="arr"><div class="names" id="names"></div><div class="lanes" id="lanes"></div></section>
<script src="data.js"></script><script src="vol.js"></script><script>{t['js']}</script><script src="engine.js"></script></body></html>"""

ROOMBASE = "W:1000,H:500,x0:128,x1:872,y0:10,y1:490,K:.32,eye:.52"
GEL = """(k,c)=>`<radialGradient id="g-${k}" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".18" stop-color="${c}" stop-opacity=".55"/><stop offset=".75" stop-color="${c}" stop-opacity=".72"/><stop offset="1" stop-color="${c}" stop-opacity=".95"/></radialGradient>`"""
MERID = """<path d="M${x-rx} ${y} A${rx} ${ry*.28} 0 0 0 ${x+rx} ${y}" fill="none" stroke="#fff" stroke-opacity=".4"/><ellipse cx="${x}" cy="${y}" rx="${rx*.32}" ry="${ry}" fill="none" stroke="#fff" stroke-opacity=".28"/>"""
def lab(font, w1, c1, c2, upper=False, sz=15):
    n = "b.name.toUpperCase()" if upper else "b.name"
    return f"""(b,y,xl,xr)=>`<text x="${{xl}}" y="${{y-1}}" text-anchor="end" font-family="{font}" font-weight="{w1}" font-size="{sz}" fill="{c1}">${{{n}}}</text><text x="${{xl}}" y="${{y+14}}" text-anchor="end" font-family="{font}" font-size="11.5" fill="{c2}">${{b.hz}}</text><text x="${{xr}}" y="${{y-1}}" font-family="{font}" font-weight="700" font-size="13.5" fill="{c1}">${{b.good}}</text>`+(b.bad?`<text x="${{xr}}" y="${{y+14}}" font-family="{font}" font-size="12" fill="{c2}">vs. ${{b.bad}}</text>`:'')"""

themes = []
# A — Lineup sunset
themes.append(dict(file='a-lineup.html', name='Lineup', fonts='family=Big+Shoulders+Display:wght@800;900&family=Figtree:wght@400;500;600;700',
 css="""body{background:#f3f1fb;color:#241446;font:14px/1.4 Figtree,sans-serif;grid-template:56px 1fr 214px/1fr 296px;grid-template-areas:"hdr hdr" "room ed" "arr arr"}
.hdr{background:#241446;color:#fff}.logo{font:900 25px 'Big Shoulders Display';text-transform:uppercase}.logo span{color:#ffd23f}
nav a{color:#cfc6e8}nav a.on{background:#ffd23f;color:#241446}
.songs span{border:1px solid #6b5a96;border-radius:6px;padding:4px 10px;font-size:13px;color:#cfc6e8}.songs .on{background:#fff;color:#241446;font-weight:700}
.views span{padding:4px 10px;font-size:12.5px;font-weight:600;color:#cfc6e8}.views .on{background:#ff5a36;color:#fff;border-radius:6px}
.ed{background:#fff;border-left:1px solid #ddd6ee}.edtitle{font:900 30px 'Big Shoulders Display';text-transform:uppercase;line-height:1}.edsub{font-size:12.5px;color:#5a4c7a;margin-top:-4px}
.row input{accent-color:#ff5a36}.nudge{background:#fff8e1;border:1.5px solid #f0a500;border-radius:10px;padding:9px 11px}
.arr{background:#fff;border-top:3px solid #241446}.names .hd,.ruler{background:#241446;color:#fff}.names .sel,.lane.sel{background:#fff3c4}
.lane{border-bottom:1px solid #f0ecf8}.names div{border-bottom:1px solid #f0ecf8}.ph{background:#ff5a36}
.tp{position:absolute;right:10px;top:2px;color:#fff;z-index:2}.play{width:20px;height:20px;border-radius:50%;background:#ff5a36;border:0;display:grid;place-items:center}""",
 html='<header class="hdr"><div class="logo">3D Mix <span>Lab</span></div>'+NAV+'<div class="sp"></div><div class="songs"><span class="on">1 · Dreams</span><span>2</span><span>3</span></div><div class="views"><span>Front</span><span>Bird\'s-Eye</span><span class="on">3D</span></div></header>',
 edextra='', 
 js="""const fills=['#ffd23f','#ffb53d','#ff8f4a','#f0627c','#b44c9a','#5b3a8e'];
const sh=(h,a)=>{const n=parseInt(h.slice(1),16);let r=n>>16,g=n>>8&255,b=n&255;return `rgb(${Math.round(r+(36-r)*a)},${Math.round(g+(20-g)*a)},${Math.round(b+(70-b)*a)})`};
window.TH={colors:{vocals:'#ffffff',drums:'#ffffff',bass:'#ffffff',guitars:'#ffffff',keys:'#ffffff'},grad:(k,c)=>`<radialGradient id="g-${k}" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#e9e2ff" stop-opacity=".6"/></radialGradient>`,
room:{"""+ROOMBASE+""",ceil:'#ece7fa',floor:'#2e1b57',line:'stroke="#241446" stroke-opacity=".12"',shadow:'#0d0520',shadowOp:.5,
 band:i=>({back:fills[i],side:sh(fills[i],.14),side2:sh(fills[i],.22)}),label:"""+lab('Figtree',800,'#241446','#5a4c7a')+"""},
sphere:(it,c,x,y,rx,ry,s,sel)=>{const fs=Math.round({F:20,M:15,B:12.5}[it.depth]);return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#g-vocals)" stroke="#241446" stroke-width="${sel?3:1.3}"/>"""+MERID.replace('#fff','#241446').replace('.4','.18').replace('.28','.12')+"""<text x="${x}" y="${y+fs*.35}" text-anchor="middle" font-family="Big Shoulders Display" font-weight="900" font-size="${fs}" fill="#241446" paint-order="stroke" stroke="rgba(255,255,255,.75)" stroke-width="3">${it.name.toUpperCase()}</text>`}};
window.TH.colors={vocals:'#e0457b',drums:'#f07a22',bass:'#7a4fd0',guitars:'#2f9e5b',keys:'#1c94b8'};""",
 ))
# B — Liner notes riso
themes.append(dict(file='b-liner-notes.html', name='Liner notes', fonts='family=Schibsted+Grotesk:wght@400;500;700;900',
 css="""body{background:#eef1f2;color:#1b2a4a;font:14px/1.4 'Schibsted Grotesk',sans-serif;grid-template:58px 1fr 214px/300px 1fr;grid-template-areas:"hdr hdr" "ed room" "ed arr"}
.hdr{border-bottom:2px solid #1b2a4a}.logo{font-weight:900;font-size:22px;letter-spacing:-.02em}.logo b{color:#ff48b0}
nav a{color:#4d5b78;border-radius:999px}nav a.on{background:#1b2a4a;color:#fff}
.songs span,.views span{border:1.5px solid #1b2a4a;border-radius:999px;padding:3px 11px;font-size:12.5px;font-weight:500}.songs .on,.views .on{background:#ff48b0;border-color:#ff48b0;color:#fff}.views{gap:4px}
.ed{border-right:2px solid #1b2a4a;background:#f7f9fa}.edtitle{font-weight:900;font-size:30px;letter-spacing:-.03em;line-height:1}.edsub{color:#4d5b78;font-size:13px;margin-top:-4px}
.row input{accent-color:#ff48b0}.nudge{background:#ffe800;border:1.5px solid #1b2a4a;border-radius:10px;padding:9px 11px}
.cred{font-size:12.5px;border-top:2px solid #1b2a4a;padding-top:8px;margin-top:4px}.cred div{display:flex;gap:6px;align-items:baseline;padding:1.5px 0}.cred .d{flex:1;border-bottom:1.5px dotted #9aa6b8}.cred .v{color:#4d5b78}
.arr{border-top:2px solid #1b2a4a}.names .hd{color:#4d5b78}.ruler{color:#4d5b78;border-bottom:1.5px solid #1b2a4a}.names .sel,.lane.sel{background:#ffe80066}
.lane b{mix-blend-mode:multiply;opacity:.85}.ph{background:#ff48b0}.names i{mix-blend-mode:multiply}
.tp{position:absolute;right:10px;top:-1px}.play{width:20px;height:20px;border-radius:50%;background:#1b2a4a;border:0;display:grid;place-items:center}""",
 html='<header class="hdr"><div class="logo">3D Mix <b>Lab</b></div>'+NAV+'<div class="sp"></div><div class="songs"><span class="on">1 Dreams</span><span>2</span><span>3</span></div><div class="views"><span>Front</span><span>Bird\'s-Eye</span><span class="on">3D</span></div></header>',
 edtitle='Lead Vocal', edextra='<div class="cred"><div><b>Dreams</b><span class="d"></span><span class="v">Fleetwood Mac, 1977</span></div><div>Diagrammed by<span class="d"></span><span class="v">you</span></div><div>Instruments<span class="d"></span><span class="v">10</span></div><div>Overlaps to check<span class="d"></span><span class="v">3</span></div></div>',
 js="""window.TH={colors:{vocals:'#ff48b0',drums:'#ff6c2f',bass:'#765ba7',guitars:'#00a95c',keys:'#0078bf'},
grad:(k,c)=>`<radialGradient id="g-${k}" cx="34%" cy="28%" r="80%"><stop offset="0" stop-color="${c}" stop-opacity=".35"/><stop offset=".6" stop-color="${c}" stop-opacity=".72"/><stop offset="1" stop-color="${c}" stop-opacity=".9"/></radialGradient>`,
room:{"""+ROOMBASE+""",extraDefs:'<pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="#1b2a4a" fill-opacity=".18"/></pattern>',ceil:'#f4f6f7',floor:'url(#dots)',line:'stroke="#1b2a4a" stroke-opacity=".14"',edge:'stroke="#1b2a4a" stroke-width="2"',
 band:i=>({back:i%2?'#f4f6f7':'#fbfcfc',side:i%2?'#e1e6ea':'#e8ecef'}),label:"""+lab('Schibsted Grotesk',900,'#1b2a4a','#4d5b78')+"""},
sphere:(it,c,x,y,rx,ry,s,sel)=>{const fs=Math.max(12,16*s);return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#g-${it.cat})" style="mix-blend-mode:multiply"/><ellipse cx="${x-rx*.32}" cy="${y-ry*.42}" rx="${rx*.22}" ry="${ry*.12}" fill="#fff" fill-opacity=".55" transform="rotate(-18 ${x-rx*.32} ${y-ry*.42})"/>${sel?`<ellipse cx="${x}" cy="${y}" rx="${rx+4}" ry="${ry+4}" fill="none" stroke="#1b2a4a" stroke-width="2.5"/>`:''}<text x="${x}" y="${y+fs*.35}" text-anchor="middle" font-family="Schibsted Grotesk" font-weight="900" font-size="${fs}" fill="#1b2a4a">${it.name}</text>`}};"""))
# C — Setlist gaffer
themes.append(dict(file='c-setlist.html', name='Setlist', fonts='family=Permanent+Marker&family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@700',
 css="""body{background:#e9eef2;color:#202326;font:14px/1.4 Barlow,sans-serif;grid-template:54px 1fr 214px/236px 1fr;grid-template-areas:"hdr hdr" "ed room" "ed arr"}
.hdr{background:#fff;border-bottom:1px solid #cfd6dc}.logo{font:22px 'Permanent Marker'}nav a{color:#5a6066}nav a.on{background:#2b2d30;color:#fff}
.views span{border:1.5px solid #2b2d30;padding:4px 11px;font-size:12.5px;font-weight:600}.views span+span{border-left:0}.views .on{background:#2b2d30;color:#fff}
.sheet{background:#fff;padding:20px 14px 12px;position:relative;box-shadow:0 2px 6px rgba(0,0,0,.12);transform:rotate(-1.2deg);margin-bottom:6px}
.sheet:before,.sheet:after{content:'';position:absolute;top:-9px;width:60px;height:18px;background:rgba(43,45,48,.88)}.sheet:before{left:-10px;transform:rotate(-14deg)}.sheet:after{right:-10px;transform:rotate(12deg)}
.set{font:19px/1.3 'Permanent Marker'}.set .on{color:#d6246e}.set .todo{color:#a2a9b0}.set small{display:block;font:12px Barlow;color:#5a6066}
.edtitle{font:22px 'Permanent Marker';border-top:6px solid #2b2d30;padding-top:8px}.edsub{font-size:12.5px;color:#5a6066;margin-top:-6px}
.row input{accent-color:#d6246e}.nudge{background:#fff3a8;border-radius:8px;padding:8px 10px}
.arr{background:#fff;border-top:1px solid #cfd6dc}.names .hd{background:#2b2d30;color:#fff;font-family:'Barlow Condensed'}.ruler{background:#2b2d30;color:#ddd}
.names .sel,.lane.sel{background:#fff3a8}.names i{border-radius:1px;width:14px;height:7px}.lane b{border-radius:1px;opacity:.85}.ph{background:#d6246e}
.lane,.names div{border-bottom:1px solid #eef1f3}.tp{position:absolute;right:10px;top:1px;color:#fff}.play{width:20px;height:20px;border-radius:50%;background:#ff5fa2;border:0;display:grid;place-items:center}""",
 html='<header class="hdr"><div class="logo">3D Mix Lab</div>'+NAV+'<div class="sp"></div><div class="views"><span>Front</span><span>Bird\'s-Eye</span><span class="on">3D</span></div></header>',
 edextra='', 
 js="""window.TH={colors:{vocals:'#ff5fa2',drums:'#ff9a3c',bass:'#9b7bff',guitars:'#3fcf7c',keys:'#3fb6ff'},grad:"""+GEL+""",
room:{"""+ROOMBASE+""",ceil:'#f3f6f8',floor:'#cfd6dc',line:'stroke="#2b2d30" stroke-opacity=".12"',edge:'stroke="#2b2d30" stroke-width="2"',
 band:i=>({back:i%2?'#f1f4f6':'#f8fafb',side:i%2?'#d8dfe5':'#dde3e8'}),label:"""+lab('Barlow Condensed',700,'#202326','#5a6066',True,16)+"""},
sphere:(it,c,x,y,rx,ry,s,sel)=>{const fs=Math.max(13,18*s);return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#g-${it.cat})" stroke="#2b2d30" stroke-width="${sel?3.5:1.4}" stroke-opacity="${sel?1:.6}"/>"""+MERID+"""<text x="${x}" y="${y+fs*.35}" text-anchor="middle" font-family="Permanent Marker" font-size="${fs}" fill="#202326" paint-order="stroke" stroke="rgba(255,255,255,.75)" stroke-width="3">${it.name}</text>`}};"""))
# D — Studio after hours (warm wood live room)
themes.append(dict(file='d-live-room.html', name='Live room', fonts='family=Bricolage+Grotesque:opsz,wght@12..96,400..800',
 css="""body{background:#231a15;color:#f3e6cf;font:14px/1.4 'Bricolage Grotesque',sans-serif;grid-template:56px 1fr 214px/78px 1fr 290px;grid-template-areas:"rail hdr hdr" "rail room ed" "rail arr arr"}
.rail{grid-area:rail;background:#ffb547;color:#231a15;display:flex;flex-direction:column;align-items:center;gap:14px;padding-top:12px;font-weight:800;font-size:11px;text-align:center}
.rail .lg{font-size:20px;line-height:.9;letter-spacing:-.02em}.rail a{padding:8px 4px;width:100%}.rail a.on{background:#231a15;color:#ffb547}
.hdr{border-bottom:1px solid #4a3a2f}.hdr h1{font-size:22px;font-weight:800;letter-spacing:-.02em}.hdr h1 span{color:#c9b28f;font-weight:500;font-size:15px;margin-left:8px}
.songs span,.views span{padding:4px 11px;font-size:12.5px;font-weight:600;border-radius:999px;color:#c9b28f}.songs .on,.views .on{background:#f3e6cf;color:#231a15}
.ed{background:#2c211b;border-left:1px solid #4a3a2f}.edtitle{font-size:26px;font-weight:800;letter-spacing:-.02em;line-height:1}.edsub{color:#c9b28f;font-size:13px;margin-top:-4px}
.row input{accent-color:#ffb547}.row output{color:#c9b28f}.nudge{background:#3d2e22;border:1.5px solid #ffb547;border-radius:10px;padding:9px 11px}
.arr{background:#1c1511;border-top:1px solid #4a3a2f}.names .hd,.ruler{color:#a8916f}.names .sel,.lane.sel{background:#3d2e22}.lane,.names div{border-bottom:1px solid #2a201a}.ph{background:#ffb547}
.tp{position:absolute;right:10px;top:1px}.play{width:20px;height:20px;border-radius:50%;background:#ffb547;border:0;display:grid;place-items:center}""",
 html='<nav class="rail"><div class="lg">3D<br>MIX<br>LAB</div><a class="on">My 3 Songs</a><a>Diagram a Song</a><a>Challenges</a><a>Examples</a><a>Turn In</a></nav><header class="hdr"><h1>Dreams<span>Fleetwood Mac · Song 1 of 3</span></h1><div class="sp"></div><div class="songs"><span class="on">1</span><span>2</span><span>3</span></div><div class="views"><span>Front</span><span>Bird\'s-Eye</span><span class="on">3D</span></div></header>',
 edextra='',
 js="""window.TH={colors:{vocals:'#ff6f91',drums:'#ffa040',bass:'#a98bff',guitars:'#5fd38d',keys:'#53c3e8'},grad:(k,c)=>`<radialGradient id="g-${k}" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="#fff4dc" stop-opacity=".95"/><stop offset=".2" stop-color="${c}" stop-opacity=".6"/><stop offset=".8" stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity=".9"/></radialGradient>`,
room:{"""+ROOMBASE+""",extraDefs:'<pattern id="rug" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#6a2a24"/><path d="M0 7h14M7 0v14" stroke="#7d362e" stroke-width="2"/></pattern>',ceil:'#2a1f18',floor:'url(#rug)',line:'stroke="#ffb547" stroke-opacity=".12"',shadow:'#000',shadowOp:.55,
 band:i=>({back:i%2?'#523a2a':'#5b4130',side:i%2?'#3d2b20':'#443024',side2:i%2?'#36261c':'#3d2b20'}),label:"""+lab('Bricolage Grotesque',800,'#f3e6cf','#a8916f')+"""},
sphere:(it,c,x,y,rx,ry,s,sel)=>{const fs=Math.max(12,16*s);return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#g-${it.cat})" stroke="${sel?'#ffb547':c}" stroke-width="${sel?3:1.2}"/>"""+MERID+"""<text x="${x}" y="${y+fs*.35}" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="${fs}" fill="#fff" paint-order="stroke" stroke="rgba(35,26,21,.75)" stroke-width="3">${it.name}</text>`}};"""))
# E — Sticker / streaming colour blocks
themes.append(dict(file='e-sticker.html', name='Sticker', fonts='family=Unbounded:wght@600;800&family=Rubik:wght@400;500;600;700',
 css="""body{background:#5b2cff;color:#14112b;font:14px/1.4 Rubik,sans-serif;grid-template:62px 1fr 206px/1fr 300px;grid-template-areas:"hdr hdr" "room ed" "arr ed";gap:10px;padding:0 12px 12px}
.hdr{color:#fff;padding:0 6px}.logo{font:800 22px Unbounded;letter-spacing:-.02em}.logo span{color:#c6f432}
nav a{color:#d9ceff}nav a.on{background:#c6f432;color:#14112b;border-radius:999px}
.songs span,.views span{padding:5px 12px;font-size:12.5px;font-weight:600;border-radius:999px;color:#d9ceff;border:2px solid #8a6bff}.songs .on,.views .on{background:#fff;color:#14112b;border-color:#fff}.views{gap:4px}
.roomw,.ed,.arr{background:#fff;border-radius:20px;border:2.5px solid #14112b}.roomw{padding:8px}
.edtitle{font:800 22px Unbounded;letter-spacing:-.02em;line-height:1.05}.edsub{color:#5a5478;font-size:13px;margin-top:-4px}
.row input{accent-color:#5b2cff}.nudge{background:#c6f432;border:2.5px solid #14112b;border-radius:14px;padding:10px 12px;font-weight:500}
.big{margin-top:auto;border-top:2.5px solid #14112b;padding-top:10px}.big b{font:800 40px Unbounded;display:block;line-height:1}.big span{font-size:12.5px;color:#5a5478}
.names .hd,.ruler{color:#5a5478}.names .sel,.lane.sel{background:#efeaff}.lane b{border:2px solid #14112b;border-radius:999px}.ph{background:#5b2cff;width:3px}
.tp{position:absolute;right:12px;top:2px}.play{width:22px;height:22px;border-radius:50%;background:#5b2cff;border:0;display:grid;place-items:center}""",
 html='<header class="hdr"><div class="logo">3D MIX <span>LAB</span></div>'+NAV+'<div class="sp"></div><div class="songs"><span class="on">1 · Dreams</span><span>2</span><span>3</span></div><div class="views"><span>Front</span><span>Bird\'s-Eye</span><span class="on">3D</span></div></header>',
 edextra='<div class="big"><b>10</b><span>instruments placed in Dreams</span></div>',
 js="""window.TH={colors:{vocals:'#ff4fa3',drums:'#ff8a1f',bass:'#8f5bff',guitars:'#1fd17a',keys:'#21b8ff'},grad:(k,c)=>`<radialGradient id="g-${k}" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="${c}" stop-opacity=".75"/><stop offset="1" stop-color="${c}" stop-opacity=".88"/></radialGradient>`,
room:{"""+ROOMBASE+""",ceil:'#f6f3ff',floor:'#c6f432',line:'stroke="#14112b" stroke-opacity=".1"',edge:'stroke="#14112b" stroke-width="2.5"',shadow:'#14112b',shadowOp:.3,
 band:i=>({back:i%2?'#f4f0ff':'#fff',side:i%2?'#e2d9ff':'#e9e2ff'}),label:"""+lab('Rubik',700,'#14112b','#5a5478')+"""},
sphere:(it,c,x,y,rx,ry,s,sel)=>{const fs=Math.max(11.5,14*s),tw=it.name.length*fs*.6+16;return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#g-${it.cat})" stroke="#14112b" stroke-width="${sel?4:2.2}"/><ellipse cx="${x-rx*.35}" cy="${y-ry*.45}" rx="${rx*.2}" ry="${ry*.1}" fill="#fff" fill-opacity=".85" transform="rotate(-20 ${x-rx*.35} ${y-ry*.45})"/><rect x="${x-tw/2}" y="${y-fs*.85}" width="${tw}" height="${fs*1.7}" rx="${fs*.85}" fill="#fff" stroke="#14112b" stroke-width="1.8"/><text x="${x}" y="${y+fs*.35}" text-anchor="middle" font-family="Rubik" font-weight="700" font-size="${fs}" fill="#14112b">${it.name}</text>`}};"""))

for t in themes:
    h = page(t)
    if t['file']=='c-setlist.html':
        h = h.replace('<aside class="ed">','<aside class="ed"><div class="sheet"><div class="set"><div class="on">1. Dreams<small>Fleetwood Mac</small></div><div class="todo">2. ________</div><div class="todo">3. ________</div></div></div>')
    pc = {'a-lineup.html':'#fff','b-liner-notes.html':'#fff','c-setlist.html':'#fff','d-live-room.html':'#231a15','e-sticker.html':'#fff'}[t['file']]
    h = h.replace('<section class="arr">','<section class="arr"><div class="tp">'+PLAY.format(c=pc)+'<span class="tm">1:42 / 4:17</span></div>')
    open(t['file'],'w').write(h)
print('ok')
