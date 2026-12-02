/* =====================================================================
   DOM overlays: captions, marker chip, the parent's phone (Scene 4) and
   the end card. Like world.js, everything is a pure function of time t.
   ===================================================================== */
const $ = id => document.getElementById(id);
const capLn1 = [...document.querySelectorAll('#cap1 .ln')];
const capLn2 = [...document.querySelectorAll('#cap2 .ln')];
const chip = $('chip'), chipTxt = $('chipTxt');
const layer = $('phoneLayer'), irisRing = $('irisRing'), wrap = $('phoneWrap'), headline = $('headline'), gridEl = $('grid');
const hlLn = [...document.querySelectorAll('#headline .ln')];

function reveal(el, p, rise = 44, blur = 12) {
  const e = eoExpo(clamp(p));
  el.style.opacity = e;
  el.style.transform = `translateY(${(1 - e) * rise}px)`;
  el.style.filter = blur && e < .999 ? `blur(${(1 - e) * blur}px)` : 'none';
}

function updateOverlays(t) {
  // caption 1 : "Where is it right now?"
  const out1 = 1 - sstep(t, 2.3, 2.6);
  capLn1.forEach((el, i) => {
    reveal(el, prog(t, .9 + .16 * i, 1.55 + .16 * i));
    el.style.opacity = el.style.opacity * out1;
  });
  $('cap1').style.visibility = (t > 0.8 && t < 2.65) ? 'visible' : 'hidden';

  // caption 2 : "LiftMe knows."
  const out2 = 1 - sstep(t, 8.0, 8.3);
  capLn2.forEach(el => { reveal(el, prog(t, 7.0, 7.6)); el.style.opacity = el.style.opacity * out2; });
  $('cap2').style.visibility = (t > 6.9 && t < 8.35) ? 'visible' : 'hidden';

  // chip that tracks the marker
  const a = sstep(t, 3.95, 4.3) * (1 - sstep(t, 7.95, 8.2));
  if (a <= 0) { chip.style.opacity = 0; return; }
  const cs = camState(t);
  let txt = 'Unknown vehicle', locked = false;
  if (t >= 5.0) txt = 'Locating…';
  if (t >= 7.3) { txt = 'Locked on  ✓'; locked = true; }
  if (chipTxt.textContent !== txt) chipTxt.textContent = txt;
  chip.classList.toggle('locked', locked);
  const pop = locked ? 1 + .08 * Math.sin(clamp((t - 7.3) / .35) * Math.PI) : 1;
  chip.style.opacity = a;
  chip.style.transformOrigin = '0 50%';
  chip.style.transform = `translate(${cs.Mpos.x + cs.mr * 1.12 + 26}px, ${cs.Mpos.y - 34}px) scale(${pop})`;
  chip.querySelector('.dot').style.boxShadow = locked ? 'none' : `0 0 0 ${6 * ((t * 1.6) % 1)}px rgba(251,176,45,${.6 * (1 - (t * 1.6) % 1)})`;
}

// ---------------------------------------------------------------- phone app map
const ROUTE = [[150, 1830], [150, 780], [150, 440], [480, 440]];
const RCUM = (() => { const a = [0]; for (let i = 1; i < ROUTE.length; i++) a.push(a[i - 1] + Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1])); return a; })();
const RTOT = RCUM[RCUM.length - 1];
function routeAt(s) {
  s = clamp(s, 0, RTOT);
  for (let i = 1; i < ROUTE.length; i++) if (s <= RCUM[i]) { const u = (s - RCUM[i - 1]) / (RCUM[i] - RCUM[i - 1]); return { x: lerp(ROUTE[i - 1][0], ROUTE[i][0], u), y: lerp(ROUTE[i - 1][1], ROUTE[i][1], u) }; }
  return { x: ROUTE[ROUTE.length - 1][0], y: ROUTE[ROUTE.length - 1][1] };
}
function routePath(c, s0, s1) {
  c.beginPath(); const p0 = routeAt(s0); c.moveTo(p0.x, p0.y);
  for (let i = 1; i < ROUTE.length - 1; i++) if (RCUM[i] > s0 && RCUM[i] < s1) c.lineTo(ROUTE[i][0], ROUTE[i][1]);
  const p1 = routeAt(s1); c.lineTo(p1.x, p1.y);
}
const SEG_A = RCUM[1];
function pinS(t) {
  if (t < 13.3) return SEG_A * eioSine(prog(t, 9.6, 13.3));
  if (t < 13.8) return SEG_A;
  return SEG_A + (RTOT - SEG_A) * eioSine(prog(t, 13.8, 15.6));
}

const amc = $('appmap'), actx = amc.getContext('2d');
function drawAppMap(t) {
  const c = actx, vw = 368, vh = 500;
  c.setTransform(2, 0, 0, 2, 0, 0);
  const s = pinS(t), pin = routeAt(s);
  const z = lerp(1.25, .98, prog(t, 9.3, 15.6));
  const cx = pin.x, cy = pin.y + 100 / z;
  c.clearRect(0, 0, vw, vh);
  c.save(); c.translate(vw / 2, vh / 2); c.scale(z, z); c.translate(-cx, -cy);
  const x0 = cx - vw / 2 / z - 40, x1 = cx + vw / 2 / z + 40, y0 = cy - vh / 2 / z - 40, y1 = cy + vh / 2 / z + 40;
  c.fillStyle = '#F2EFE6'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  const DX = 165, DY = 170, X = i => 150 + DX * i, Y = j => 440 + DY * j;
  const i0 = Math.floor((x0 - 150) / DX) - 1, i1 = Math.ceil((x1 - 150) / DX) + 1, j0 = Math.floor((y0 - 440) / DY) - 1, j1 = Math.ceil((y1 - 440) / DY) + 1;
  // blocks
  for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
    const bx = X(i) + 12, by = Y(j) + 12, bw = DX - 24, bh = DY - 24, h = hash(i, j, 77);
    if (h < .13) { // park
      c.fillStyle = '#CDE8C7'; rr(c, bx, by, bw, bh, 10); c.fill();
      for (let k = 0; k < 9; k++) { c.fillStyle = hash(i, j, 90 + k) > .5 ? '#B6DDAE' : '#A9D5A0'; c.beginPath(); c.arc(bx + 14 + hash(i, j, 100 + k) * (bw - 28), by + 14 + hash(i, j, 120 + k) * (bh - 28), 7 + hash(i, j, 140 + k) * 5, 0, 7); c.fill(); }
    } else if (h < .19) { // pond
      c.fillStyle = '#B9DDEB'; rr(c, bx, by, bw, bh, 26); c.fill();
    } else {
      c.fillStyle = '#EAE6DA'; rr(c, bx, by, bw, bh, 8); c.fill();
      for (let k = 0; k < 4; k++) {
        const w = 26 + hash(i, j, 10 + k) * 34, hh = 22 + hash(i, j, 20 + k) * 30;
        const px = bx + 8 + ((k % 2) * (bw - 16) / 2) + hash(i, j, 30 + k) * 10, py = by + 8 + (Math.floor(k / 2) * (bh - 16) / 2) + hash(i, j, 40 + k) * 8;
        c.fillStyle = '#DCD7C9'; rr(c, px, py, Math.min(w, bw / 2 - 12), Math.min(hh, bh / 2 - 12), 4); c.fill();
      }
    }
  }
  // minor roads
  const roads = (w, col, skipMain) => {
    c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'butt'; c.beginPath();
    for (let i = i0; i <= i1; i++) { if (skipMain && (i === 0 || i === 4)) continue; c.moveTo(X(i), y0); c.lineTo(X(i), y1); }
    for (let j = j0; j <= j1; j++) { if (skipMain && (j === 0 || j === 4)) continue; c.moveTo(x0, Y(j)); c.lineTo(x1, Y(j)); }
    c.stroke();
  };
  roads(19, '#D8D3C4', true); roads(15, '#FFFFFF', true);
  // main roads (yellow) + a diagonal avenue
  const mains = (w, col) => {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    c.moveTo(X(0), y0); c.lineTo(X(0), y1); c.moveTo(X(4), y0); c.lineTo(X(4), y1);
    c.moveTo(x0, Y(0)); c.lineTo(x1, Y(0)); c.moveTo(x0, Y(4)); c.lineTo(x1, Y(4));
    c.stroke();
  };
  mains(27, '#E6C25F'); mains(21, '#FFEFB0');
  c.strokeStyle = '#D8D3C4'; c.lineWidth = 19; c.beginPath(); c.moveTo(-500, 2300); c.lineTo(1500, 60); c.stroke();
  c.strokeStyle = '#fff'; c.lineWidth = 15; c.stroke();

  // route: white casing, amber where travelled, blue ahead
  c.lineJoin = 'round'; c.lineCap = 'round';
  routePath(c, 0, RTOT); c.strokeStyle = '#fff'; c.lineWidth = 15; c.stroke();
  if (s < RTOT - .5) { routePath(c, s, RTOT); c.strokeStyle = '#023EBA'; c.lineWidth = 8; c.stroke(); }
  if (s > .5) { routePath(c, 0, s); c.strokeStyle = '#FBB02D'; c.lineWidth = 8; c.stroke(); }

  // home + school markers
  const hm = { x: 104, y: 748 }, sc = { x: 538, y: 492 };
  const marker = (m, fill, ring, label, icon) => {
    c.save(); c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 8; c.shadowOffsetY = 3;
    c.fillStyle = ring; c.beginPath(); c.arc(m.x, m.y, 22, 0, 7); c.fill(); c.restore();
    c.fillStyle = fill; c.beginPath(); c.arc(m.x, m.y, 17, 0, 7); c.fill();
    icon(m);
    c.font = '700 12px Figtree'; const tw = c.measureText(label).width + 16;
    c.fillStyle = '#fff'; c.shadowColor = 'rgba(0,0,0,.2)'; c.shadowBlur = 6; rr(c, m.x - tw / 2, m.y + 28, tw, 22, 11); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#0E1A3A'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, m.x, m.y + 39.5);
  };
  marker(hm, '#fff', '#FBB02D', 'Home', m => { c.fillStyle = '#023EBA'; c.beginPath(); c.moveTo(m.x, m.y - 9); c.lineTo(m.x + 10, m.y); c.lineTo(m.x + 7, m.y); c.lineTo(m.x + 7, m.y + 8); c.lineTo(m.x - 7, m.y + 8); c.lineTo(m.x - 7, m.y); c.lineTo(m.x - 10, m.y); c.closePath(); c.fill(); });
  marker(sc, '#023EBA', '#fff', 'School', m => { c.fillStyle = '#fff'; c.fillRect(m.x - 9, m.y - 4, 18, 12); c.beginPath(); c.moveTo(m.x - 11, m.y - 4); c.lineTo(m.x, m.y - 11); c.lineTo(m.x + 11, m.y - 4); c.closePath(); c.fill(); c.fillStyle = '#023EBA'; c.fillRect(m.x - 2.5, m.y + 1, 5, 7); });
  c.restore();

  // pin (screen space)
  const px = vw / 2 + (pin.x - cx) * z, py = vh / 2 + (pin.y - cy) * z;
  for (let i = 0; i < 2; i++) { const ph = ((t / 1.2) + i / 2) % 1; c.save(); c.globalAlpha = (1 - ph) * .55; c.strokeStyle = '#FBB02D'; c.lineWidth = 3; c.beginPath(); c.arc(px, py, 20 + ph * 38, 0, 7); c.stroke(); c.restore(); }
  c.save(); c.shadowColor = 'rgba(224,155,28,.8)'; c.shadowBlur = 14; c.fillStyle = '#fff'; c.beginPath(); c.arc(px, py, 21, 0, 7); c.fill(); c.restore();
  c.drawImage(logoImg, px - 18, py - 18, 36, 36);
  // name tag
  let tag = 'Thabo';
  if (t < 13.3) { const n = Math.max(1, Math.ceil(5 * (1 - prog(t, 9.8, 13.3)))); tag = `Thabo · ${n} min`; }
  else if (t < 13.8) tag = 'Thabo · Arrived';
  else if (t < 15.6) tag = 'Thabo · John on board';
  else tag = 'Thabo · At school';
  c.font = '700 13px Figtree'; const tw = c.measureText(tag).width + 22, th = 26, ty = py - 30 - th;
  c.save(); c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 10; c.shadowOffsetY = 3; c.fillStyle = '#03045E';
  rr(c, px - tw / 2, ty, tw, th, 13); c.fill(); c.beginPath(); c.moveTo(px - 7, ty + th - 1); c.lineTo(px, ty + th + 8); c.lineTo(px + 7, ty + th - 1); c.closePath(); c.fill(); c.restore();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(tag, px, ty + th / 2 + .5);
}

// ---------------------------------------------------------------- phone UI state
const sheet = $('sheet'), toast = $('toast'), fillEl = $('fill'), tip = $('tip'), etaEl = $('eta');
const cols = [0, 1, 2, 3].map(i => $('c' + i));
function trackP(t) {
  if (t < 13.4) return 1 + .88 * prog(t, 9.8, 13.3);
  if (t < 13.8) return lerp(1.88, 2, eo3(prog(t, 13.4, 13.8)));
  return 2 + eioSine(prog(t, 13.8, 15.6));
}
function updateUI(t) {
  const sp = eoBack(prog(t, 11.4, 12.2));
  sheet.style.transform = `translateY(${(1 - sp) * 260}px)`;
  sheet.style.opacity = sstep(t, 11.4, 11.6);
  const P = trackP(t), RW = 234, L0 = 39;
  fillEl.style.width = (P / 3 * RW) + 'px';
  tip.style.left = (L0 + P / 3 * RW) + 'px';
  const fl = P >= 2.995 ? 4 : Math.floor(P + 1e-6);
  cols.forEach((el, i) => { el.classList.toggle('done', i < fl); el.classList.toggle('act', i === fl); });
  let eta;
  if (t < 13.3) eta = `Arrives in ${Math.max(1, Math.ceil(5 * (1 - prog(t, 9.8, 13.3))))} min`;
  else if (t < 13.8) eta = 'Arrived';
  else if (t < 15.6) eta = 'Drop-off 07:25';
  else eta = 'Dropped off ✓';
  if (etaEl.textContent !== eta) etaEl.textContent = eta;
  // notification banner
  const tin = eoBack(prog(t, 13.45, 13.95)), tout = ei3(prog(t, 15.0, 15.4));
  toast.style.opacity = t < 13.45 || t > 15.45 ? 0 : 1;
  toast.style.transform = `translateY(${(1 - tin) * -120 - tout * 120}px)`;
}

// ---------------------------------------------------------------- phone layer + end card
const E = { logo: $('elogo'), r1: $('ring1'), r2: $('ring2'), word: $('eword'), by: $('eby'), rule: $('erule'), tag: $('etag'), url: $('eurl') };
function updatePhone(t) {
  if (t < 8.6) { layer.style.visibility = 'hidden'; irisRing.style.visibility = 'hidden'; return; }
  layer.style.visibility = 'visible';
  const Ri = 1500 * eio3(prog(t, 8.65, 9.55));
  layer.style.clipPath = Ri >= 1499 ? 'none' : `circle(${Ri}px at ${D8.x}px ${D8.y}px)`;
  if (Ri > 6 && Ri < 1440) {
    irisRing.style.visibility = 'visible';
    irisRing.style.left = (D8.x - Ri) + 'px'; irisRing.style.top = (D8.y - Ri) + 'px';
    irisRing.style.width = irisRing.style.height = (2 * Ri) + 'px';
  } else irisRing.style.visibility = 'hidden';

  gridEl.style.transform = `translateY(${(t * 16) % 130}px)`;

  // phone pull-back
  const q = eio3(prog(t, 9.3, 10.9));
  const k = lerp(1.72, 1.15, q), ty = lerp(-680, -50, q);
  const ex = sstep(t, 15.85, 16.35);
  wrap.style.transform = `perspective(2600px) translateY(${ty + ex * 110}px) scale(${k * (1 - .04 * ex)}) rotateX(${lerp(4, 0, q)}deg) rotateY(${lerp(8, 0, q)}deg)`;
  wrap.style.opacity = 1 - ex;
  wrap.style.visibility = ex >= 1 ? 'hidden' : 'visible';

  // headline
  hlLn.forEach((el, i) => { reveal(el, prog(t, 10.55 + .16 * i, 11.2 + .16 * i), 40, 10); el.style.opacity = el.style.opacity * (1 - ex); });

  if (t >= 8.6 && t < 16.4) { drawAppMap(t); updateUI(t); }

  // end card
  const lo = prog(t, 16.05, 16.65);
  E.logo.style.opacity = sstep(t, 16.05, 16.35);
  E.logo.style.transform = `scale(${lerp(.55, 1, eoBack(lo))})`;
  [[E.r1, 16.3], [E.r2, 16.7]].forEach(([el, st]) => {
    const ph = prog(t, st, st + 1.2);
    el.style.opacity = ph > 0 && ph < 1 ? .85 * (1 - ph) : 0;
    el.style.transform = `scale(${1 + 1.5 * eo3(ph)})`;
  });
  const rv = (el, a, b, rise = 48) => { const e = eoExpo(prog(t, a, b)); el.style.opacity = e; el.style.transform = `translateY(${(1 - e) * rise}px)`; };
  rv(E.word, 16.3, 16.85); rv(E.by, 16.45, 16.95, 30);
  E.rule.style.opacity = prog(t, 16.6, 16.7); E.rule.style.transform = `scaleX(${eo3(prog(t, 16.6, 17.0))})`;
  rv(E.tag, 16.65, 17.2); rv(E.url, 16.9, 17.45);
}
