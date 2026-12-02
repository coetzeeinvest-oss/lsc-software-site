/* =====================================================================
   World canvas: Scene 1 (street + minibus), Scene 2 (pull-back to a map,
   the globe and a satellite) and the dive into the satellite dish.
   Everything is a pure function of time t (seconds), so any frame can be
   rendered in isolation.
   ===================================================================== */
const W = 1080, H = 1920;
const F = { x: 540, y: 1160 };      // where the minibus rests = focal point of the pull-back
const GY = 1340;                     // ground line (tyre contact) of the minibus

// ---------------------------------------------------------------- helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const ss = x => x * x * (3 - 2 * x);
const sstep = (x, a, b) => ss(clamp((x - a) / (b - a)));
const eo3 = x => 1 - Math.pow(1 - x, 3);
const ei3 = x => x * x * x;
const eio3 = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eioSine = x => -(Math.cos(Math.PI * x) - 1) / 2;
const eoBack = x => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const eoExpo = x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(i, j, k) { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

const world = document.getElementById('world');
const wctx = world.getContext('2d');
const off = document.createElement('canvas'); off.width = W; off.height = H;
const octx = off.getContext('2d');

// ---------------------------------------------------------------- camera / timeline
const T_BUB0 = 2.6, T_BUB1 = 3.95;       // street shrinks into the marker (iris)
const T_Z0 = 2.6, T_Z1 = 6.9;            // continuous pull-back
const EARTH = 6.371e6;
const S0 = 6, S1 = 520 / EARTH;           // px per metre at start / end of the pull-back
const CITY = { lat: -33.92, lon: 18.42 }; // Cape Town
const MARK_END = { x: 540, y: 1390 };

function camState(t) {
  const u = prog(t, T_Z0, T_Z1), ez = eio3(u);
  const S = Math.exp(lerp(Math.log(S0), Math.log(S1), ez));
  const Rp = S * EARTH;
  const e = ss(prog(t, 5.3, 6.8));
  const dphi = 36 * e;
  const Mpos = { x: lerp(F.x, MARK_END.x, e), y: lerp(F.y, MARK_END.y, e) };
  const C = { x: Mpos.x, y: Mpos.y + Rp * Math.sin(dphi * Math.PI / 180) };
  const mr = lerp(58, 20, ss(prog(t, 4.0, 6.3)));
  return { S, Rp, e, dphi, Mpos, C, mr };
}

// satellite placement
function satXform(t) {
  const tt = Math.min(t, 8.0);
  const p = eo3(prog(tt, 5.7, 7.3));
  const fl = clamp((tt - 7.2) / .6);
  return {
    x: lerp(700, 540, p) + Math.sin(tt * 1.3) * 5 * fl,
    y: lerp(-520, 690, p) + Math.sin(tt * 1.7) * 7 * fl,
    s: lerp(1.6, 1.0, p),
    rot: lerp(26, -10, p) * Math.PI / 180 + Math.sin(tt * 1.1) * 0.035 * fl,
  };
}
function dishPos(t) {
  const q = satXform(t), d = { x: 0, y: 176 * q.s };
  const cs = Math.cos(q.rot), sn = Math.sin(q.rot);
  return { x: q.x + d.x * cs - d.y * sn, y: q.y + d.x * sn + d.y * cs };
}
const D8 = dishPos(8.0);
window.D8 = D8;
const diveZoom = t => 1 + 2.4 * eio3(prog(t, 8.0, 9.2));

// ---------------------------------------------------------------- street (scene 1)
const SK = (() => {
  const r = rng(11), far = [], near = [], stars = [], bokeh = [];
  let x = -1300;
  while (x < 2500) { const w = 60 + r() * 90; far.push({ x, w, h: 170 + r() * 330 }); x += w + r() * 8; }
  x = -1300;
  while (x < 2500) {
    const w = 70 + r() * 110, h = 90 + r() * 240, wins = [];
    for (let yy = 20; yy < h - 14; yy += 26) for (let xx = 12; xx < w - 16; xx += 22) if (r() < .30) wins.push([xx, yy, r()]);
    near.push({ x, w, h, wins }); x += w + r() * 10;
  }
  for (let i = 0; i < 90; i++) stars.push({ x: -900 + r() * 2900, y: -500 + r() * 1150, r: .8 + r() * 1.7, ph: r() * 6.28, a: .3 + r() * .6 });
  for (let i = 0; i < 20; i++) bokeh.push({ x: -700 + r() * 2500, y: 880 + r() * 300, r: 18 + r() * 38, a: .10 + r() * .18, warm: r() < .55 });
  return { far, near, stars, bokeh };
})();

function busState(t) {
  const x0 = -470, x1 = 540, T = 2.3;
  const X = tt => lerp(x0, x1, eo3(prog(tt, 0, T)));
  const x = X(t), v = (X(t + .01) - X(t - .01)) / .02;
  const brake = Math.sin(clamp((t - 1.0) / 1.3) * Math.PI);
  const rebound = t > 2.3 ? Math.sin(clamp((t - 2.3) / .9) * Math.PI) * Math.exp(-(t - 2.3) * 2) : 0;
  const idle = 1 - clamp(Math.abs(v) / 250);
  const bob = Math.sin(t * 9) * 1.6 * clamp(Math.abs(v) / 600) + Math.sin(t * 41) * .8 * idle * (t > 2.0 ? 1 : 0);
  return { x, v, wheel: (x - x0) / 52, pitch: 1.5 * brake - 0.7 * rebound, bob };
}

function busShape(c, wheelAng, lit) {
  // body, ground = y 0, front = +x
  const body = () => {
    c.beginPath();
    c.moveTo(-380, -78); c.lineTo(-380, -276);
    c.quadraticCurveTo(-380, -302, -354, -302);
    c.lineTo(236, -302);
    c.quadraticCurveTo(262, -302, 276, -280);
    c.lineTo(322, -204);
    c.quadraticCurveTo(330, -188, 350, -186);
    c.lineTo(374, -182);
    c.quadraticCurveTo(388, -180, 388, -160);
    c.lineTo(388, -102);
    c.quadraticCurveTo(388, -84, 368, -84);
    c.lineTo(-364, -84); c.quadraticCurveTo(-380, -84, -380, -100);
    c.closePath();
  };
  // paint
  let g = c.createLinearGradient(0, -302, 0, -78);
  g.addColorStop(0, '#F6F8FF'); g.addColorStop(.45, '#DDE3F4'); g.addColorStop(1, '#A9B3D4');
  c.fillStyle = g; body(); c.fill();
  c.save(); body(); c.clip();
  // roof highlight + lower shade
  c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(-380, -302, 640, 5);
  g = c.createLinearGradient(0, -150, 0, -78); g.addColorStop(0, 'rgba(60,70,120,0)'); g.addColorStop(1, 'rgba(40,50,110,.45)');
  c.fillStyle = g; c.fillRect(-380, -150, 770, 80);
  // belt line + door seams
  c.fillStyle = 'rgba(90,104,160,.55)'; c.fillRect(-380, -168, 700, 3);
  c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(-380, -165, 700, 2);
  c.strokeStyle = 'rgba(90,104,160,.6)'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(170, -296); c.lineTo(170, -92); c.moveTo(-300, -168); c.lineTo(-300, -92); c.stroke();
  // sliding-door handle
  c.fillStyle = '#7F8AB3'; rr(c, 146, -212, 14, 34, 5); c.fill();
  // windows
  const win = (x0, x1) => {
    c.beginPath(); c.moveTo(x0, -262); c.lineTo(x1, -262); c.lineTo(x1, -176); c.lineTo(x0, -176); c.closePath();
  };
  const wins = [[-346, -254], [-244, -152], [-142, -50], [-40, 52], [64, 156]];
  for (const [a, b] of wins) {
    const wg = c.createLinearGradient(0, -262, 0, -176);
    wg.addColorStop(0, '#12186E'); wg.addColorStop(1, lit ? '#2A2F86' : '#0A0F4A');
    c.fillStyle = wg; rr(c, a, -262, b - a, 86, 9); c.fill();
    c.save(); rr(c, a, -262, b - a, 86, 9); c.clip();
    c.fillStyle = 'rgba(180,200,255,.16)';
    c.beginPath(); c.moveTo(a + 8, -262); c.lineTo(a + 40, -262); c.lineTo(a + 12, -176); c.lineTo(a - 14, -176); c.closePath(); c.fill();
    // faint seat-backs, nobody visible
    c.fillStyle = 'rgba(3,4,40,.55)'; rr(c, a + 18, -222, 22, 46, 8); c.fill(); rr(c, a + 56, -222, 22, 46, 8); c.fill();
    c.restore();
  }
  // front door glass
  const fg = c.createLinearGradient(0, -262, 0, -176); fg.addColorStop(0, '#12186E'); fg.addColorStop(1, '#0A0F4A');
  c.fillStyle = fg; c.beginPath(); c.moveTo(184, -262); c.lineTo(244, -262); c.quadraticCurveTo(254, -262, 260, -250); c.lineTo(306, -184); c.lineTo(306, -176); c.lineTo(184, -176); c.closePath(); c.fill();
  c.fillStyle = 'rgba(180,200,255,.16)'; c.beginPath(); c.moveTo(196, -262); c.lineTo(226, -262); c.lineTo(200, -176); c.lineTo(184, -176); c.lineTo(184, -250); c.closePath(); c.fill();
  // dark lower bumper strips
  c.fillStyle = '#6D78A3'; c.fillRect(-380, -104, 770, 20);
  c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(-380, -104, 770, 3);
  c.restore();
  // wheel arches
  for (const wx of [-232, 238]) { c.fillStyle = '#05062B'; c.beginPath(); c.arc(wx, -52, 68, Math.PI, 0); c.lineTo(wx + 68, -40); c.lineTo(wx - 68, -40); c.closePath(); c.fill(); }
  // wheels
  for (const wx of [-232, 238]) {
    c.save(); c.translate(wx, -52);
    c.fillStyle = '#0A0B2E'; c.beginPath(); c.arc(0, 0, 53, 0, 7); c.fill();
    c.strokeStyle = '#22285F'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 47, 0, 7); c.stroke();
    c.fillStyle = '#3A4482'; c.beginPath(); c.arc(0, 0, 33, 0, 7); c.fill();
    c.rotate(wheelAng);
    c.strokeStyle = '#B5BFE3'; c.lineWidth = 6; c.lineCap = 'round';
    for (let i = 0; i < 5; i++) { c.rotate(Math.PI * 2 / 5); c.beginPath(); c.moveTo(7, 0); c.lineTo(28, 0); c.stroke(); }
    c.fillStyle = '#C7CFEE'; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill();
    c.restore();
  }
  // mirror, headlight, tail light
  c.fillStyle = '#2A3170'; rr(c, 296, -214, 22, 14, 5); c.fill();
  c.fillStyle = '#FFF6DA'; rr(c, 378, -162, 14, 40, 6); c.fill();
  c.fillStyle = '#FF5A4D'; rr(c, -386, -170, 10, 52, 5); c.fill();
}

function drawBus(c, t) {
  const b = busState(t);
  c.save();
  c.translate(b.x, GY + b.bob);
  c.rotate(b.pitch * Math.PI / 180);
  // ground shadow
  const sh = c.createRadialGradient(0, 8, 10, 0, 8, 430); sh.addColorStop(0, 'rgba(0,0,25,.65)'); sh.addColorStop(1, 'rgba(0,0,25,0)');
  c.save(); c.scale(1, .1); c.fillStyle = sh; c.beginPath(); c.arc(0, 80, 430, 0, 7); c.fill(); c.restore();
  // wet-road reflection
  c.save(); c.translate(0, 6); c.scale(1, -.5); c.globalAlpha = .06; busShape(c, b.wheel, false); c.restore();
  // headlight beam: cone in air + pool on road
  c.save(); c.globalCompositeOperation = 'lighter';
  let g = c.createLinearGradient(380, 0, 1250, 0); g.addColorStop(0, 'rgba(255,238,190,.40)'); g.addColorStop(1, 'rgba(255,238,190,0)');
  c.fillStyle = g; c.beginPath(); c.moveTo(384, -150); c.lineTo(1250, -270); c.lineTo(1250, 20); c.lineTo(384, -122); c.closePath(); c.fill();
  c.save(); c.translate(760, 34); c.scale(1, .17);
  g = c.createRadialGradient(0, 0, 0, 0, 0, 520); g.addColorStop(0, 'rgba(255,240,200,.55)'); g.addColorStop(1, 'rgba(255,240,200,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 520, 0, 7); c.fill(); c.restore();
  // headlamp flare + tail glow
  g = c.createRadialGradient(388, -142, 0, 388, -142, 120); g.addColorStop(0, 'rgba(255,248,225,.9)'); g.addColorStop(.25, 'rgba(255,225,150,.35)'); g.addColorStop(1, 'rgba(255,200,100,0)');
  c.fillStyle = g; c.beginPath(); c.arc(388, -142, 120, 0, 7); c.fill();
  g = c.createRadialGradient(-384, -146, 0, -384, -146, 90); g.addColorStop(0, 'rgba(255,70,60,.75)'); g.addColorStop(1, 'rgba(255,70,60,0)');
  c.fillStyle = g; c.beginPath(); c.arc(-384, -146, 90, 0, 7); c.fill();
  c.restore();
  busShape(c, b.wheel, false);
  c.restore();
}

function lamp(c, x, glowK) {
  // pole
  c.fillStyle = '#141C78'; c.fillRect(x - 6, 800, 12, 440);
  c.beginPath(); c.moveTo(x - 6, 810); c.quadraticCurveTo(x - 4, 770, x + 56, 770); c.lineTo(x + 56, 782); c.quadraticCurveTo(x + 8, 784, x + 6, 824); c.closePath(); c.fill();
  c.fillStyle = '#FFE2A0'; rr(c, x + 30, 776, 56, 11, 5); c.fill();
  c.save(); c.globalCompositeOperation = 'lighter';
  let g = c.createRadialGradient(x + 58, 790, 0, x + 58, 790, 340 * glowK); g.addColorStop(0, 'rgba(255,214,130,.75)'); g.addColorStop(.3, 'rgba(255,190,90,.22)'); g.addColorStop(1, 'rgba(255,170,60,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x + 58, 790, 340 * glowK, 0, 7); c.fill();
  // cone to the ground
  g = c.createLinearGradient(0, 790, 0, 1240); g.addColorStop(0, 'rgba(255,205,120,.20)'); g.addColorStop(1, 'rgba(255,205,120,0)');
  c.fillStyle = g; c.beginPath(); c.moveTo(x + 50, 792); c.lineTo(x + 66, 792); c.lineTo(x + 250, 1240); c.lineTo(x - 130, 1240); c.closePath(); c.fill();
  // wet streak on the road
  c.save(); c.translate(x + 58, 1440); c.scale(.16, 1);
  g = c.createRadialGradient(0, 0, 0, 0, 0, 260); g.addColorStop(0, 'rgba(255,205,120,.30)'); g.addColorStop(1, 'rgba(255,205,120,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 260, 0, 7); c.fill(); c.restore();
  c.restore();
}

function drawStreet(c, t) {
  // sky
  let g = c.createLinearGradient(0, -600, 0, 1200);
  g.addColorStop(0, '#01011F'); g.addColorStop(.38, '#03045E'); g.addColorStop(.74, '#0B2CA6'); g.addColorStop(1, '#3768DA');
  c.fillStyle = g; c.fillRect(-1100, -800, 3300, 2000);
  // stars
  for (const s of SK.stars) { c.globalAlpha = s.a * (.7 + .3 * Math.sin(t * 2 + s.ph)) * (1 - clamp((s.y + 500) / 1700) * .4); c.fillStyle = '#fff'; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  // dusk glow on the horizon
  c.save(); c.translate(540, 1190); c.scale(1, .34);
  g = c.createRadialGradient(0, 0, 0, 0, 0, 1250); g.addColorStop(0, 'rgba(255,184,70,.42)'); g.addColorStop(.5, 'rgba(255,150,60,.14)'); g.addColorStop(1, 'rgba(255,150,60,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1250, 0, 7); c.fill(); c.restore();
  // skyline
  c.fillStyle = '#0A1C8A'; for (const b of SK.far) c.fillRect(b.x, 1190 - b.h, b.w, b.h + 4);
  g = c.createLinearGradient(0, 960, 0, 1200); g.addColorStop(0, 'rgba(60,100,220,0)'); g.addColorStop(1, 'rgba(60,100,220,.40)');
  c.fillStyle = g; c.fillRect(-1300, 960, 3800, 240);
  for (const b of SK.near) {
    c.fillStyle = '#060868'; c.fillRect(b.x, 1196 - b.h, b.w, b.h);
    for (const w of b.wins) { const tw = .5 + .5 * Math.sin(t * .8 + w[2] * 20); c.fillStyle = `rgba(255,214,130,${.35 + .4 * w[2] * tw})`; c.fillRect(b.x + w[0], 1196 - b.h + w[1], 9, 12); }
  }
  // bokeh in the distance
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const k of SK.bokeh) { g = c.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.r); const col = k.warm ? '255,200,110' : '110,160,255'; g.addColorStop(0, `rgba(${col},${k.a})`); g.addColorStop(.8, `rgba(${col},${k.a * .7})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(k.x, k.y, k.r, 0, 7); c.fill(); }
  c.restore();
  // far pavement + kerb
  c.fillStyle = '#0B1273'; c.fillRect(-1100, 1196, 3300, 38);
  c.fillStyle = 'rgba(120,150,255,.35)'; c.fillRect(-1100, 1230, 3300, 3);
  // lamps behind the bus
  lamp(c, 120, 1); lamp(c, 905, 1);
  // road
  g = c.createLinearGradient(0, 1234, 0, 1620); g.addColorStop(0, '#07095F'); g.addColorStop(1, '#02032C');
  c.fillStyle = g; c.fillRect(-1100, 1234, 3300, 400);
  // sheen
  c.save(); c.globalCompositeOperation = 'lighter'; g = c.createLinearGradient(0, 1234, 0, 1420); g.addColorStop(0, 'rgba(90,130,255,.16)'); g.addColorStop(1, 'rgba(90,130,255,0)'); c.fillStyle = g; c.fillRect(-1100, 1234, 3300, 190); c.restore();
  // lane markings
  c.fillStyle = 'rgba(255,240,205,.5)'; for (let x = -1160; x < 2300; x += 230) c.fillRect(x, 1482, 130, 9);
  c.fillStyle = 'rgba(255,240,205,.30)'; c.fillRect(-1100, 1256, 3300, 5);
  // near kerb + foreground pavement
  c.fillStyle = '#0D1485'; c.fillRect(-1100, 1618, 3300, 26);
  c.fillStyle = 'rgba(140,170,255,.38)'; c.fillRect(-1100, 1618, 3300, 3);
  g = c.createLinearGradient(0, 1644, 0, 2600); g.addColorStop(0, '#0A0C63'); g.addColorStop(1, '#04054A');
  c.fillStyle = g; c.fillRect(-1100, 1644, 3300, 1100);
  c.strokeStyle = 'rgba(120,150,255,.10)'; c.lineWidth = 3; c.beginPath();
  for (let x = -1200; x < 2400; x += 170) { c.moveTo(540 + (x - 540) * 1, 1650); c.lineTo(540 + (x - 540) * 1.9, 2600); }
  c.stroke();
  // the minibus
  drawBus(c, t);
  // foreground lamp post, out of focus, for depth
  c.save(); c.globalCompositeOperation = 'lighter';
  g = c.createRadialGradient(985, 400, 0, 985, 400, 300); g.addColorStop(0, 'rgba(255,214,130,.55)'); g.addColorStop(.5, 'rgba(255,190,90,.18)'); g.addColorStop(1, 'rgba(255,170,60,0)');
  c.fillStyle = g; c.beginPath(); c.arc(985, 400, 300, 0, 7); c.fill(); c.restore();
  c.fillStyle = '#020431'; c.fillRect(972, 420, 32, 2300); c.fillRect(940, 400, 70, 40);
  // vignette
  g = c.createRadialGradient(540, 1100, 500, 540, 1100, 1500); g.addColorStop(0, 'rgba(0,0,25,0)'); g.addColorStop(1, 'rgba(0,0,25,.55)');
  c.fillStyle = g; c.fillRect(-1100, -800, 3300, 3500);
}

// ---------------------------------------------------------------- map (top-down LOD network)
const LOD = [
  { d: 90, wm: 11, min: 1.4, col: '70,110,225', a: .55 },
  { d: 360, wm: 15, min: 1.8, col: '80,120,230', a: .60 },
  { d: 1440, wm: 22, min: 2.4, col: '120,160,245', a: .65 },
  { d: 5760, wm: 30, min: 3.2, col: '251,176,45', a: .50 },
  { d: 23040, wm: 44, min: 4.5, col: '251,176,45', a: .70 },
  { d: 92160, wm: 60, min: 6, col: '255,214,120', a: .85 },
];
function drawMap(c, cs, alphaMul) {
  if (alphaMul < .01) return;
  const S = cs.S;
  c.save(); c.translate(F.x, F.y);
  c.globalAlpha = alphaMul;
  let g = c.createRadialGradient(0, 0, 0, 0, 0, 1500);
  g.addColorStop(0, '#0A1585'); g.addColorStop(.5, '#05086A'); g.addColorStop(1, '#02033A');
  c.fillStyle = g; c.fillRect(-F.x - 60, -F.y - 60, W + 120, H + 120);
  const ext = 1500;
  for (let k = 0; k < LOD.length; k++) {
    const L = LOD[k], dpx = L.d * S;
    const a = ss(clamp((dpx - 26) / 50)) * (1 - ss(clamp((dpx - 700) / 1500))) * L.a;
    if (a < .015) continue;
    c.save(); c.rotate(.28 + k * .37);
    const n0 = Math.floor(-ext / dpx) - 1, n1 = Math.ceil(ext / dpx) + 1;
    // city blocks / parks (only where cells are big enough to read)
    if (k <= 2 && dpx > 52 && dpx < 1400) {
      for (let i = n0; i < n1; i++) for (let j = n0; j < n1; j++) {
        const cx = (i + .5) * dpx, cy = (j + .5) * dpx;
        if (cx * cx + cy * cy > ext * ext) continue;
        const h = hash(i, j, 10 + k);
        if (h < .12) { c.fillStyle = `rgba(40,200,170,${.11 * a / L.a})`; c.fillRect(i * dpx, j * dpx, dpx, dpx); }
        else if (h < .55) { c.fillStyle = `rgba(90,130,240,${.09 * a / L.a})`; c.fillRect(i * dpx, j * dpx, dpx, dpx); }
      }
    }
    c.lineWidth = Math.max(L.min, Math.min(70, L.wm * S));
    c.strokeStyle = `rgba(${L.col},${a})`;
    c.beginPath();
    for (let i = n0; i <= n1; i++) {
      if (!(k < 3 && hash(i, k, 1) > .82)) { const x = (i + (hash(i, k, 2) - .5) * .3) * dpx; c.moveTo(x, -ext); c.lineTo(x, ext); }
      if (!(k < 3 && hash(i, k, 3) > .82)) { const y = (i + (hash(i, k, 4) - .5) * .3) * dpx; c.moveTo(-ext, y); c.lineTo(ext, y); }
    }
    c.stroke();
    c.restore();
  }
  c.restore();
}

// ---------------------------------------------------------------- space + globe
const LAND = topojson.feature(LAND_TOPO, LAND_TOPO.objects.land);
const GRAT = d3.geoGraticule().step([10, 10])();
const STARS = (() => { const r = rng(5), a = []; for (let i = 0; i < 170; i++) a.push({ x: r() * W, y: r() * H, r: .7 + r() * 1.9, ph: r() * 6.28, a: .25 + r() * .7 }); return a; })();

function drawSpaceBG(c, t, cs) {
  const a = ss(prog(t, 5.2, 6.4));
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#01011C'); g.addColorStop(.6, '#020654'); g.addColorStop(1, '#03106E');
  c.fillStyle = g; c.fillRect(-W, -H, 3 * W, 3 * H);
  c.globalCompositeOperation = 'lighter';
  g = c.createRadialGradient(540, 1250, 0, 540, 1250, 900); g.addColorStop(0, 'rgba(40,90,230,.30)'); g.addColorStop(1, 'rgba(40,90,230,0)');
  c.fillStyle = g; c.fillRect(-W, -H, 3 * W, 3 * H);
  g = c.createRadialGradient(240, 420, 0, 240, 420, 600); g.addColorStop(0, 'rgba(120,70,220,.12)'); g.addColorStop(1, 'rgba(120,70,220,0)');
  c.fillStyle = g; c.fillRect(-W, -H, 3 * W, 3 * H);
  c.globalCompositeOperation = 'source-over';
  for (const s of STARS) { c.globalAlpha = a * s.a * (.65 + .35 * Math.sin(t * 2.2 + s.ph)); c.fillStyle = '#fff'; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill(); }
  c.restore();
}

function drawGlobe(c, t, cs) {
  const a = 1 - ss(clamp((cs.Rp - 14000) / 28000));
  if (a <= .001) return;
  const proj = d3.geoOrthographic().rotate([-CITY.lon, -(CITY.lat - cs.dphi)]).scale(cs.Rp).translate([cs.C.x, cs.C.y]).clipAngle(90).precision(.6);
  const path = d3.geoPath(proj, c);
  const small = cs.Rp < 6000;
  c.save(); c.globalAlpha = a;
  if (cs.Rp < 4000) { // atmosphere
    const g = c.createRadialGradient(cs.C.x, cs.C.y, cs.Rp * .96, cs.C.x, cs.C.y, cs.Rp * 1.22);
    g.addColorStop(0, 'rgba(110,160,255,.55)'); g.addColorStop(.25, 'rgba(70,120,240,.22)'); g.addColorStop(1, 'rgba(40,90,230,0)');
    c.fillStyle = g; c.beginPath(); c.arc(cs.C.x, cs.C.y, cs.Rp * 1.22, 0, 7); c.fill();
  }
  // ocean
  c.beginPath(); path({ type: 'Sphere' });
  if (small) {
    const g = c.createRadialGradient(cs.C.x - cs.Rp * .35, cs.C.y - cs.Rp * .45, cs.Rp * .1, cs.C.x, cs.C.y, cs.Rp * 1.05);
    g.addColorStop(0, '#0B2AA8'); g.addColorStop(.6, '#06157C'); g.addColorStop(1, '#03084F'); c.fillStyle = g;
  } else c.fillStyle = '#071A8E';
  c.fill();
  // graticule
  c.beginPath(); path(GRAT); c.lineWidth = 1.5; c.strokeStyle = 'rgba(110,150,255,.16)'; c.stroke();
  // land
  c.beginPath(); path(LAND);
  c.fillStyle = '#1446D2'; c.fill();
  c.lineWidth = small ? 1.4 : 2.5; c.strokeStyle = 'rgba(150,185,255,.75)'; c.stroke();
  if (small) { // volume: highlight + terminator
    c.save(); c.beginPath(); c.arc(cs.C.x, cs.C.y, cs.Rp, 0, 7); c.clip();
    let g = c.createRadialGradient(cs.C.x - cs.Rp * .4, cs.C.y - cs.Rp * .5, 0, cs.C.x - cs.Rp * .4, cs.C.y - cs.Rp * .5, cs.Rp * 1.25);
    g.addColorStop(0, 'rgba(150,190,255,.22)'); g.addColorStop(1, 'rgba(150,190,255,0)'); c.fillStyle = g; c.fillRect(cs.C.x - cs.Rp, cs.C.y - cs.Rp, cs.Rp * 2, cs.Rp * 2);
    g = c.createRadialGradient(cs.C.x - cs.Rp * .15, cs.C.y - cs.Rp * .2, cs.Rp * .55, cs.C.x, cs.C.y, cs.Rp * 1.02);
    g.addColorStop(0, 'rgba(0,0,40,0)'); g.addColorStop(1, 'rgba(0,0,40,.62)'); c.fillStyle = g; c.fillRect(cs.C.x - cs.Rp, cs.C.y - cs.Rp, cs.Rp * 2, cs.Rp * 2);
    c.restore();
    c.beginPath(); c.arc(cs.C.x, cs.C.y, cs.Rp, 0, 7); c.lineWidth = 3; c.strokeStyle = 'rgba(170,205,255,.35)'; c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------- marker (the LiftMe logo) + rings
function drawMarker(c, x, y, r, a) {
  if (a <= 0 || r < 2) return;
  c.save(); c.globalAlpha = a;
  c.shadowColor = 'rgba(251,176,45,.85)'; c.shadowBlur = r * .9;
  c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r * 1.12, 0, 7); c.fill();
  c.shadowBlur = 0;
  c.drawImage(logoImg, x - r, y - r, r * 2, r * 2);
  c.restore();
}
function drawPings(c, t, x, y, r0, a, period = 1.1, rings = 3, reach = 190) {
  c.save(); c.lineWidth = 4;
  for (let i = 0; i < rings; i++) {
    const ph = ((t / period) + i / rings) % 1;
    c.globalAlpha = a * (1 - ph) * .75; c.strokeStyle = '#FBB02D';
    c.beginPath(); c.arc(x, y, r0 * 1.15 + ph * reach, 0, 7); c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------- satellite
function drawSatellite(c, x, y, s, rot, t, glow) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  // wings
  for (const sg of [-1, 1]) {
    c.save(); c.scale(sg, 1);
    c.fillStyle = '#8F9BC6'; c.fillRect(66, -7, 80, 14);
    c.fillStyle = '#C5CDEA'; c.fillRect(66, -7, 80, 4);
    const pts = [[146, -60], [408, -78], [408, 78], [146, 60]];
    c.beginPath(); c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.closePath();
    let g = c.createLinearGradient(146, -70, 408, 80); g.addColorStop(0, '#1B45D6'); g.addColorStop(.55, '#0F2AA6'); g.addColorStop(1, '#0A1B80');
    c.fillStyle = g; c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(150,185,255,.75)'; c.lineWidth = 3; c.beginPath();
    for (let i = 1; i < 5; i++) { const xx = 146 + (262 * i) / 5, hh = 60 + (18 * i) / 5; c.moveTo(xx, -hh); c.lineTo(xx, hh); }
    for (const f of [-.34, .34]) { c.moveTo(146, 60 * f * 1.0); c.lineTo(408, 78 * f * 1.0); }
    c.stroke();
    g = c.createLinearGradient(146, -78, 300, 78); g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(.5, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(146, -80, 262, 160);
    c.restore();
    c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = '#FBB02D';
    c.beginPath(); c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.closePath(); c.stroke();
    c.restore();
  }
  // dish mount + dish
  c.fillStyle = '#8F9BC6'; rr(c, -20, 92, 40, 40, 8); c.fill();
  c.save(); c.translate(0, 150); c.scale(1, .38);
  let g = c.createRadialGradient(0, 0, 4, 0, 0, 84); g.addColorStop(0, '#2B3FC4'); g.addColorStop(1, '#03045E');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 84, 0, 7); c.fill();
  c.lineWidth = 12; c.strokeStyle = '#FBB02D'; c.stroke();
  c.restore();
  c.strokeStyle = '#E8ECFA'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 150); c.lineTo(0, 176); c.stroke();
  c.fillStyle = '#FBB02D'; c.beginPath(); c.arc(0, 178, 9, 0, 7); c.fill();
  // body
  g = c.createLinearGradient(-72, 0, 72, 0); g.addColorStop(0, '#F7F9FF'); g.addColorStop(.55, '#D9DFF3'); g.addColorStop(1, '#9EA9CF');
  c.fillStyle = g; rr(c, -72, -102, 144, 206, 26); c.fill();
  c.save(); rr(c, -72, -102, 144, 206, 26); c.clip();
  c.fillStyle = '#03045E'; c.fillRect(-72, -102, 144, 40);
  c.fillStyle = '#FBB02D'; c.fillRect(-72, -20, 144, 42);
  c.save(); c.beginPath(); c.rect(-72, -20, 144, 42); c.clip(); c.rotate(-26 * Math.PI / 180); c.fillStyle = '#03045E';
  for (let i = -12; i < 12; i++) c.fillRect(i * 17, -60, 11, 140); c.restore();
  c.fillStyle = 'rgba(3,4,94,.14)'; c.fillRect(-72, 30, 144, 74);
  c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 66, 31, 0, 7); c.fill(); c.drawImage(logoImg, -27, 39, 54, 54);
  g = c.createLinearGradient(-72, 0, 72, 0); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(.3, 'rgba(255,255,255,0)'); g.addColorStop(.75, 'rgba(0,0,60,0)'); g.addColorStop(1, 'rgba(0,0,60,.35)');
  c.fillStyle = g; c.fillRect(-72, -102, 144, 206);
  c.restore();
  // antenna
  c.strokeStyle = '#C5CDEA'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -102); c.lineTo(0, -150); c.stroke();
  const bl = .5 + .5 * Math.sin(t * 5);
  c.fillStyle = '#FBB02D'; c.beginPath(); c.arc(0, -156, 9, 0, 7); c.fill();
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = .6 * bl; g = c.createRadialGradient(0, -156, 0, 0, -156, 34); g.addColorStop(0, 'rgba(255,200,90,1)'); g.addColorStop(1, 'rgba(255,200,90,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, -156, 34, 0, 7); c.fill(); c.restore();
  // emitter glow
  if (glow > 0) {
    c.save(); c.globalCompositeOperation = 'lighter';
    g = c.createRadialGradient(0, 178, 0, 0, 178, 120 + 120 * glow); g.addColorStop(0, `rgba(255,236,190,${.95 * glow})`); g.addColorStop(.3, `rgba(255,190,80,${.55 * glow})`); g.addColorStop(1, 'rgba(255,170,50,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 178, 240, 0, 7); c.fill(); c.restore();
  }
  c.restore();
}

function drawSignal(c, t, cs) {
  const a = sstep(t, 7.15, 7.45) * (1 - sstep(t, 8.0, 8.5));
  if (a <= 0) return;
  const D = dishPos(t), M = cs.Mpos;
  c.save(); c.globalAlpha = a;
  c.lineCap = 'round'; c.strokeStyle = 'rgba(251,176,45,.95)'; c.lineWidth = 5; c.shadowColor = 'rgba(251,176,45,.9)'; c.shadowBlur = 16;
  c.setLineDash([2, 24]); c.lineDashOffset = t * 90;
  c.beginPath(); c.moveTo(M.x, M.y - 24); c.lineTo(D.x, D.y + 14); c.stroke();
  c.setLineDash([]); c.shadowBlur = 24;
  for (let i = 0; i < 3; i++) {
    const p = (t * .9 + i / 3) % 1;
    c.globalAlpha = a * Math.sin(p * Math.PI);
    c.fillStyle = '#FFE7B0'; c.beginPath(); c.arc(lerp(M.x, D.x, p), lerp(M.y - 24, D.y + 14, p), 9, 0, 7); c.fill();
  }
  c.restore();
}

// ---------------------------------------------------------------- compose
function renderStreetBubble(c, t) {
  const p = prog(t, T_BUB0, T_BUB1), pe = eio3(p);
  const s0 = 1.05, s1 = 65 * 1.05 / 1450;
  const s = t < T_BUB0 ? 1 + .05 * eo3(prog(t, 0, T_BUB0)) : s0 * Math.pow(s1 / s0, pe);
  const R = t < T_BUB0 ? 1e5 : 1450 * s / 1.05;
  c.save();
  if (t >= T_BUB0) { c.beginPath(); c.arc(F.x, F.y, R, 0, 7); c.clip(); }
  c.translate(F.x, F.y); c.scale(s, s); c.translate(-F.x, -F.y);
  drawStreet(c, t);
  c.restore();
  return { R, p, s };
}

function renderWorld(c, t) {
  c.fillStyle = '#03045E'; c.fillRect(0, 0, W, H);
  if (t < T_BUB0) { renderStreetBubble(c, t); return; }
  const cs = camState(t);
  const mapA = sstep(cs.S, .0006, .002);

  c.save();
  const z = diveZoom(t);
  if (z !== 1) { c.translate(D8.x, D8.y); c.scale(z, z); c.translate(-D8.x, -D8.y); }
  drawSpaceBG(c, t, cs);
  drawMap(c, cs, mapA);
  drawGlobe(c, t, cs);
  drawSignal(c, t, cs);
  // marker + pings (after the bubble has become the marker)
  const mA = sstep(t, T_BUB1 - .35, T_BUB1 + .05);
  drawPings(c, t, cs.Mpos.x, cs.Mpos.y, cs.mr, mA * (1 - sstep(t, 8.0, 8.4)));
  drawMarker(c, cs.Mpos.x, cs.Mpos.y, cs.mr, mA);
  // satellite
  if (t > 5.6) {
    const q = satXform(t);
    const glow = sstep(t, 7.9, 8.8);
    drawSatellite(c, q.x, q.y, q.s, q.rot, t, glow);
    // receive-ping at the dish when it locks
    const lk = t - 7.25;
    if (lk > 0 && lk < 1.2) {
      const D = dishPos(t); c.save(); c.lineWidth = 5; c.strokeStyle = '#FBB02D';
      for (let i = 0; i < 2; i++) { const ph = clamp((lk - i * .25) / .9); if (ph <= 0 || ph >= 1) continue; c.globalAlpha = (1 - ph) * .8; c.beginPath(); c.arc(D.x, D.y, 20 + ph * 130, 0, 7); c.stroke(); }
      c.restore();
    }
  }
  c.restore();

  // street bubble shrinking into the marker
  if (t < T_BUB1 + .05) {
    const b = renderStreetBubbleOverlay(c, t);
  }
  // dive: light flooding from the dish, rings
  drawDiveFX(c, t);
}

function renderStreetBubbleOverlay(c, t) {
  const p = prog(t, T_BUB0, T_BUB1), pe = eio3(p);
  const fade = 1 - sstep(p, .78, .96);
  const s0 = 1.05, s1 = 65 * 1.05 / 1450, s = s0 * Math.pow(s1 / s0, pe), R = 1450 * s / 1.05;
  if (fade > 0) {
    c.save(); c.globalAlpha = fade;
    c.beginPath(); c.arc(F.x, F.y, R, 0, 7); c.clip();
    c.translate(F.x, F.y); c.scale(s, s); c.translate(-F.x, -F.y);
    drawStreet(c, t);
    c.restore();
  }
  // rim
  const rim = sstep(R, 1250, 900) * 1; // appears once the iris is inside the frame
  c.save(); c.globalAlpha = Math.max(rim, 0) * (1 - sstep(p, .9, 1));
  c.lineWidth = lerp(6, 8, 1 - clamp(R / 700)); c.strokeStyle = '#fff'; c.shadowColor = 'rgba(251,176,45,.9)'; c.shadowBlur = 30;
  c.beginPath(); c.arc(F.x, F.y, R, 0, 7); c.stroke(); c.restore();
}

function drawDiveFX(c, t) {
  if (t < 7.9 || t > 9.6) return;
  const glowA = sstep(t, 7.9, 8.9);
  const rad = 130 + 1500 * ei3(prog(t, 8.3, 9.3));
  c.save(); c.globalCompositeOperation = 'lighter';
  let g = c.createRadialGradient(D8.x, D8.y, 0, D8.x, D8.y, rad);
  g.addColorStop(0, `rgba(255,245,215,${.95 * glowA})`); g.addColorStop(.35, `rgba(255,200,100,${.6 * glowA})`); g.addColorStop(1, 'rgba(255,170,50,0)');
  c.fillStyle = g; c.beginPath(); c.arc(D8.x, D8.y, rad, 0, 7); c.fill();
  c.restore();
  c.save(); c.lineWidth = 7; c.strokeStyle = '#FBB02D';
  for (let i = 0; i < 3; i++) {
    const tt = t - (8.05 + .3 * i); if (tt <= 0) continue;
    const ph = clamp(tt / 1.1); c.globalAlpha = (1 - ph) * .8;
    c.beginPath(); c.arc(D8.x, D8.y, 40 + eo3(ph) * 1300, 0, 7); c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------- motion blur wrapper
const SHUTTER = 1 / 60;
function blurN(t) {
  if (t < 2.3) return 4;
  if (t >= 2.5 && t <= 7.05) return 6;
  if (t >= 7.9 && t <= 9.6) return 6;
  return 1;
}
function renderWorldBlur(t) {
  const hidden = t > 9.65;
  world.style.visibility = hidden ? 'hidden' : 'visible';
  if (hidden) return;
  const n = blurN(t);
  if (n <= 1) { renderWorld(wctx, t); return; }
  for (let i = 0; i < n; i++) {
    renderWorld(octx, t - (i / (n - 1)) * SHUTTER);
    wctx.globalAlpha = 1 / (i + 1);
    wctx.drawImage(off, 0, 0);
  }
  wctx.globalAlpha = 1;
}
