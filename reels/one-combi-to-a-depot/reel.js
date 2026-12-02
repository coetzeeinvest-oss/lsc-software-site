/* LiftMe reel: "From one combi to a depot in 4 moves" (29s, 1080x1920, 30fps)
   Everything is a pure function of time: window.seek(t) draws the frame at t seconds.
   Preview in a browser: open index.html (plays in real time) or index.html?t=12.5 (one frame).
   Render to mp4: node render.mjs */
(function () {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, x) => a + (b - a) * x;
const eo3 = x => 1 - Math.pow(1 - x, 3);
const eio = x => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eob = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const sm = x => x * x * (3 - 2 * x);
const hex2 = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
const mix = (a, b, x) => { const A = hex2(a), B = hex2(b); return 'rgb(' + A.map((v, i) => Math.round(lerp(v, B[i], x))).join(',') + ')'; };

/* ------------------------------------------------------------------ timeline */
const T = {
  s0: [0, 3], s1: [3, 10.8], s2: [10.8, 16.4], s3: [16.4, 21.2], s4: [21.2, 26.0], s5: [26.0, 29.0],
  split: 7.2,                    // Move 1: the portal beat ends and the "your own company" brand cards begin
  end: 29
};
/* Scenes 2-5 and their combi upgrades were authored on the original 28s timeline. Tm() maps an original
   time onto the current one and Om() maps back, so those scenes keep their authored numbers. */
const SEG = [[9, 10.8, 6, 5.6], [15, 16.4, 5, 4.8], [20, 21.2, 5, 4.8], [25, 26.0, 3, 3]];   // [old start, new start, old length, new length]
const Tm = o => { for (let i = SEG.length - 1; i >= 0; i--) { const g = SEG[i]; if (o >= g[0]) return g[1] + (o - g[0]) * g[3] / g[2]; } return o; };
const Om = t => { for (let i = SEG.length - 1; i >= 0; i--) { const g = SEG[i]; if (t >= g[1]) return g[0] + (t - g[1]) * g[2] / g[3]; } return t; };
T.up = [6.3, Tm(14.0), Tm(18.6), Tm(24.0)];   // moments each milestone marker passes the combi (level up)

/* ------------------------------------------------------------------ icons (stroke, 24px grid) */
const IC = {
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  repeat: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  starfill: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>',
  drop: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>'
};
const icon = n => '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' + IC[n] + '</svg>';
document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = icon(el.dataset.ic); });
const setIcon = (el, n) => { if (el.dataset.ic !== n) { el.dataset.ic = n; el.innerHTML = icon(n); } };

/* ------------------------------------------------------------------ helpers */
function wrapWords(el) {
  const out = [];
  (function walk(node) {
    Array.from(node.childNodes).forEach(ch => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach(tok => {
          if (!tok) return;
          if (/^\s+$/.test(tok)) frag.appendChild(document.createTextNode(' '));
          else { const s = document.createElement('span'); s.className = 'w'; s.innerHTML = tok.replace(/\u2019/g, '<span class="ap">\u2019</span>').replace(/([.,?!])$/, '<span class="pd">$1</span>'); frag.appendChild(s); out.push(s); }
        });
        node.replaceChild(frag, ch);
      } else if (ch.nodeType === 1) walk(ch);
    });
  })(el);
  return out;
}
function words(ws, t, t0, step = .07, dur = .5) {
  ws.forEach((w, i) => {
    const p = eo3(prog(t, t0 + i * step, t0 + i * step + dur));
    w.style.opacity = p; w.style.transform = 'translateY(' + ((1 - p) * 38) + 'px)';
  });
}
function pop(el, p, o = {}) {
  const y = o.y == null ? 40 : o.y, s = o.s == null ? .94 : o.s, x = o.x || 0;
  el.style.opacity = clamp(p);
  el.style.transform = 'translate(' + ((1 - p) * x) + 'px,' + ((1 - p) * y) + 'px) scale(' + lerp(s, 1, p) + ')';
}
function sceneOn(id, a, b, t, exit = .3) {
  const el = $(id);
  const on = t >= a - 1e-6 && t < b;
  el.style.visibility = on ? 'visible' : 'hidden';
  if (!on) return false;
  const o = eio(prog(t, b - exit, b));
  el.style.opacity = 1 - o;
  el.style.transform = 'translateY(' + (-30 * o) + 'px)';
  return true;
}
function centerOf(el) {
  let x = 0, y = 0, e = el; const w = el.offsetWidth, h = el.offsetHeight;
  while (e && e.id !== 'root') { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
  return [x + w / 2, y + h / 2];
}
function fmtR(v) {
  const c = Math.round(v * 100), r = Math.floor(c / 100), d = String(c % 100).padStart(2, '0');
  return 'R' + String(r).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + d;
}
const starPts = (cx, cy, R, r) => { let p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r : R; p.push((cx + Math.cos(a) * rad).toFixed(2) + ',' + (cy + Math.sin(a) * rad).toFixed(2)); } return p.join(' '); };

/* ------------------------------------------------------------------ background grid */
(function () {
  const g = $('#grid'); let s = '';
  for (let i = 0; i <= 10; i++) s += '<path d="M0 ' + i * 252 + 'H1740" />';
  for (let i = 0; i <= 10; i++) s += '<path d="M' + i * 174 + ' 0V2520" />';
  g.innerHTML = '<g stroke="rgba(150,175,255,.085)" stroke-width="2.4" fill="none">' + s + '</g>' +
    '<g stroke="rgba(255,255,255,.065)" stroke-width="2.6" fill="none">' +
    '<path d="M0 760C380 560 760 980 1740 640"/><path d="M0 1500C420 1380 900 1700 1740 1380"/><path d="M420 0C300 700 620 1500 380 2520"/>' +
    '<circle cx="360" cy="1760" r="190"/><circle cx="1180" cy="560" r="260"/></g>';
})();

/* ------------------------------------------------------------------ brands */
/* LiftMe's own look (the hero combi) plus three example operators wearing their own logo and colours. */
const LIFTME = { id: 'liftme', body: ['#F7C463', '#FBB02D', '#E09B1C'], ink: '#03045E', mid: '#FBB02D', rim: '#FFF1D6' };
const OPERATORS = [
  { id: 'lagoon', n1: 'Lagoon', n2: 'Scholar Lifts', slug: 'lagoon', glyph: 'leaf', body: ['#8FE9DD', '#1FB5A6', '#0C8C82'], ink: '#053E3A', mid: '#3FD6C6', rim: '#E4FFFB', accent: '#0E9F94', accentInk: '#FFFFFF', tint: '#D5F5F0' },
  { id: 'jacaranda', n1: 'Jacaranda', n2: 'Kids Transport', slug: 'jacaranda', glyph: 'bloom', body: ['#C4B8FF', '#8F7BFF', '#6D4AFF'], ink: '#241470', mid: '#B3A3FF', rim: '#EFEAFF', accent: '#6D4AFF', accentInk: '#FFFFFF', tint: '#E7E1FF' },
  { id: 'protea', n1: 'Protea', n2: 'School Runs', slug: 'protea', glyph: 'bolt', body: ['#FFB3A6', '#FF6B5B', '#DE4636'], ink: '#5E160F', mid: '#FF9B8A', rim: '#FFEBE6', accent: '#E8503F', accentInk: '#FFFFFF', tint: '#FFE0DA' }
];
/* the real LiftMe mark (media/icons/favicon.svg), defined once and reused with <use> */
const LM_SYMBOL = '<symbol id="lmLogo" viewBox="0 0 200 200"><defs>' +
  '<linearGradient id="lmFill" x1="20" y1="10" x2="180" y2="190" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#F7C463"/><stop offset=".55" stop-color="#FBB02D"/><stop offset="1" stop-color="#E09B1C"/></linearGradient>' +
  '<clipPath id="lmClip"><circle cx="100" cy="100" r="100"/></clipPath>' +
  '<pattern id="lmTread" width="17" height="60" patternUnits="userSpaceOnUse"><rect width="17" height="60" fill="#03045E"/><rect x="12.5" width="4.5" height="60" fill="#FBB02D"/></pattern>' +
  '<linearGradient id="lmSkidFade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".16" stop-color="#fff"/><stop offset=".84" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
  '<mask id="lmSkidMask"><rect x="-70" y="70" width="340" height="60" fill="url(#lmSkidFade)"/></mask></defs>' +
  '<circle cx="100" cy="100" r="100" fill="url(#lmFill)"/>' +
  '<g clip-path="url(#lmClip)"><g mask="url(#lmSkidMask)"><g transform="rotate(-26 100 100)"><rect x="-70" y="70" width="340" height="60" fill="url(#lmTread)"/></g></g></g></symbol>';
/* operator logo marks: a simple glyph on a dark disc, drawn around (0,0), ~24 units across */
function glyph(kind, fill) {
  if (kind === 'leaf') return '<path d="M-9 8 C-11 -4 -3 -11 10 -10 C11 3 4 10 -9 8 Z" fill="' + fill + '"/>';
  if (kind === 'bloom') return [0, 1, 2, 3, 4].map(i => { const a = (i * 72 - 90) * Math.PI / 180; return '<circle cx="' + (Math.cos(a) * 6.5).toFixed(2) + '" cy="' + (Math.sin(a) * 6.5).toFixed(2) + '" r="4.7" fill="' + fill + '"/>'; }).join('') + '<circle r="3" fill="#fff" fill-opacity=".9"/>';
  if (kind === 'bolt') return '<polygon points="3,-12 -8,2 -1.5,2 -3,12 8,-3 1.5,-3" fill="' + fill + '"/>';
  return '';
}
/* a brand's logo disc of radius r centred on (0,0): the LiftMe mark, or the operator's own glyph */
function emblemInner(b, r) {
  if (b.id === 'liftme') return '<circle r="' + r + '" fill="#03045E"/><use href="#lmLogo" x="' + (-r * .82).toFixed(2) + '" y="' + (-r * .82).toFixed(2) + '" width="' + (r * 1.64).toFixed(2) + '" height="' + (r * 1.64).toFixed(2) + '"/>';
  return '<circle r="' + r + '" fill="' + b.ink + '" stroke="' + b.mid + '" stroke-width="' + (r * .13).toFixed(2) + '"/><g transform="scale(' + (r / 22).toFixed(3) + ')">' + glyph(b.glyph, b.mid) + '</g>';
}

/* ------------------------------------------------------------------ combi (side profile, facing right) */
const BODY = 'M20 206 L20 84 Q20 52 52 52 L392 52 Q410 52 422 64 L478 122 Q486 130 498 132 L524 138 Q540 142 540 160 L540 190 Q540 206 522 206 Z';
const PANES = [38, 126, 214, 302];
const HEAD_X = [77, 165, 253, 341, 425];
const HEAD_C = ['#FFD0B5', '#C9E7FF', '#C5EFD3', '#DDD3FF', '#FFE3A6'];
const GLASS = PANES.map(x => '<rect x="' + x + '" y="64" width="78" height="52" rx="9"/>').join('') + '<path d="M392 64 L412 64 L462 116 L392 116 Z"/>';

function combiMarkup(p, b) {
  b = b || LIFTME;
  const heads = HEAD_X.map((cx, i) => '<g id="' + p + 'h' + i + '"><circle cx="' + cx + '" cy="91" r="11.5" fill="' + HEAD_C[i] + '"/>' +
    '<path d="M' + (cx - 23) + ' 120 Q' + (cx - 23) + ' 103 ' + cx + ' 103 Q' + (cx + 23) + ' 103 ' + (cx + 23) + ' 120 Z" fill="' + HEAD_C[i] + '"/></g>').join('');
  const glare = PANES.map(x => '<path d="M' + (x + 22) + ' 64 L' + (x + 40) + ' 64 L' + (x + 18) + ' 116 L' + x + ' 116 Z"/>').join('');
  const badge = '<g id="' + p + 'badge"><g transform="translate(300 160)">' + emblemInner(b, 31) + '</g></g>';
  const sign = b.id === 'liftme'
    ? '<g id="' + p + 'sign"><rect x="300" y="31" width="84" height="22" rx="5" fill="#03045E"/><use href="#lmLogo" x="305" y="33" width="18" height="18"/><text x="328" y="46.6" font-family="Plus Jakarta Sans" font-weight="800" font-size="13.5" fill="#FBB02D">LiftMe</text></g>'
    : '<g id="' + p + 'sign"><rect x="322" y="31" width="40" height="22" rx="5" fill="' + b.ink + '"/><g transform="translate(342 42) scale(.38)">' + glyph(b.glyph, b.mid) + '</g></g>';
  return '' +
  '<defs>' +
    '<linearGradient id="' + p + 'plain" x1="0" y1="52" x2="0" y2="206" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#E5E8F2"/><stop offset="1" stop-color="#BFC5D9"/></linearGradient>' +
    '<linearGradient id="' + p + 'amber" x1="0" y1="52" x2="0" y2="206" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="' + b.body[0] + '"/><stop offset=".55" stop-color="' + b.body[1] + '"/><stop offset="1" stop-color="' + b.body[2] + '"/></linearGradient>' +
    '<linearGradient id="' + p + 'shine" x1="0" y1="52" x2="0" y2="130" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<clipPath id="' + p + 'body"><path d="' + BODY + '"/></clipPath>' +
    '<clipPath id="' + p + 'glassc">' + GLASS + '</clipPath>' +
    '<clipPath id="' + p + 'revc"><rect id="' + p + 'rev" x="0" y="0" width="0" height="300"/></clipPath>' +
    '<clipPath id="' + p + 'bandc"><rect id="' + p + 'band" x="0" y="0" width="0" height="300"/></clipPath>' +
    '<pattern id="' + p + 'tread" width="21" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(-26)"><rect width="21" height="60" fill="' + b.ink + '"/><rect x="15.5" width="5.5" height="60" fill="' + b.mid + '"/></pattern>' +
    '<linearGradient id="' + p + 'skid" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".08" stop-color="#fff"/><stop offset=".92" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<mask id="' + p + 'skidm" maskUnits="userSpaceOnUse" x="0" y="140" width="560" height="60"><rect x="20" y="146" width="520" height="28" fill="url(#' + p + 'skid)"/></mask>' +
    '<radialGradient id="' + p + 'shadow"><stop offset="0" stop-color="#00002e" stop-opacity=".62"/><stop offset="1" stop-color="#00002e" stop-opacity="0"/></radialGradient>' +
  '</defs>' +
  '<ellipse cx="280" cy="251" rx="268" ry="13" fill="url(#' + p + 'shadow)"/>' +
  '<g id="' + p + 'puffs"></g>' +
  '<g id="' + p + 'bob">' +
    '<path d="' + BODY + '" fill="url(#' + p + 'plain)"/>' +
    '<g clip-path="url(#' + p + 'revc)"><path d="' + BODY + '" fill="url(#' + p + 'amber)"/></g>' +
    '<g clip-path="url(#' + p + 'body)">' +
      '<g clip-path="url(#' + p + 'bandc)"><rect x="0" y="148" width="560" height="24" fill="url(#' + p + 'tread)" mask="url(#' + p + 'skidm)"/></g>' +
      '<rect x="0" y="40" width="560" height="100" fill="url(#' + p + 'shine)"/>' +
      '<path d="M209 58V204M386 58V204" stroke="#03045E" stroke-opacity=".2" stroke-width="2.5" fill="none"/>' +
      '<rect x="336" y="134" width="26" height="7" rx="3.5" fill="#03045E" fill-opacity=".5"/>' +
      '<circle cx="118" cy="216" r="44" fill="#03045E"/><circle cx="410" cy="216" r="44" fill="#03045E"/>' +
    '</g>' +
    '<g fill="#03045E" fill-opacity=".92">' + GLASS + '</g>' +
    '<g clip-path="url(#' + p + 'glassc)">' + heads + '</g>' +
    '<g fill="#fff" fill-opacity=".13">' + glare + '</g>' +
    '<ellipse cx="474" cy="124" rx="8" ry="13" fill="#03045E"/>' +
    '<rect x="14" y="186" width="46" height="19" rx="7" fill="#03045E"/><rect x="498" y="186" width="46" height="19" rx="7" fill="#03045E"/>' +
    '<rect x="20" y="110" width="9" height="36" rx="4" fill="#E5484D"/>' +
    '<path d="M521 143 Q534 143 539 150 L539 161 Q534 166 521 163 Z" fill="#FFF1D6"/>' +
    '<rect x="526" y="170" width="13" height="14" rx="3" fill="#03045E" fill-opacity=".8"/>' +
    badge + sign +
    '<g id="' + p + 'rack">' +
      '<g id="' + p + 'rails"><rect x="76" y="43" width="216" height="6" rx="3" fill="#03045E"/><rect x="96" y="47" width="6" height="8" fill="#03045E"/><rect x="266" y="47" width="6" height="8" fill="#03045E"/></g>' +
      '<g id="' + p + 'caseA"><rect x="86" y="-9" width="94" height="53" rx="10" fill="#1FB5A6"/><rect x="108" y="-9" width="7" height="53" fill="#03045E" fill-opacity=".28"/><rect x="152" y="-9" width="7" height="53" fill="#03045E" fill-opacity=".28"/><path d="M118 -9 q0 -13 15 -13 q15 0 15 13" fill="none" stroke="#03045E" stroke-width="6" stroke-linecap="round"/></g>' +
      '<g id="' + p + 'caseB"><rect x="192" y="5" width="72" height="39" rx="9" fill="#8F7BFF"/><rect x="212" y="5" width="6" height="39" fill="#03045E" fill-opacity=".28"/><rect x="240" y="5" width="6" height="39" fill="#03045E" fill-opacity=".28"/><path d="M214 5 q0 -11 14 -11 q14 0 14 11" fill="none" stroke="#03045E" stroke-width="5.5" stroke-linecap="round"/></g>' +
    '</g>' +
    '<g id="' + p + 'pin"><g id="' + p + 'rings"></g><path d="M0 0 C-10 -14 -24 -28 -24 -50 A24 24 0 1 1 24 -50 C24 -28 10 -14 0 0 Z" fill="#FBB02D" stroke="#FFF1D6" stroke-width="3"/><circle cx="0" cy="-50" r="9.5" fill="#03045E"/></g>' +
    '<g id="' + p + 'heart"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" transform="translate(-19.2 -19.2) scale(1.6)" fill="#FF7A93" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></g>' +
  '</g>' +
  '<g id="' + p + 'w0" transform="translate(118 216)"><circle r="34" fill="#03045E"/><circle r="27" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2"/><g id="' + p + 'wr0"><circle id="' + p + 'rim0" r="20" fill="#C7CBDC"/><circle r="20" fill="none" stroke="#03045E" stroke-opacity=".35" stroke-width="2.5"/><g stroke="#03045E" stroke-opacity=".3" stroke-width="3.5" stroke-linecap="round"><path d="M0 0V-18M0 0L17.1 -5.6M0 0L10.6 14.6M0 0L-10.6 14.6M0 0L-17.1 -5.6"/></g><g fill="#03045E"><circle cx="0" cy="-12" r="2.8"/><circle cx="11.4" cy="-3.7" r="2.8"/><circle cx="7" cy="9.7" r="2.8"/><circle cx="-7" cy="9.7" r="2.8"/><circle cx="-11.4" cy="-3.7" r="2.8"/></g><circle r="6" fill="#03045E"/></g></g>' +
  '<g id="' + p + 'w1" transform="translate(410 216)"><circle r="34" fill="#03045E"/><circle r="27" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2"/><g id="' + p + 'wr1"><circle id="' + p + 'rim1" r="20" fill="#C7CBDC"/><circle r="20" fill="none" stroke="#03045E" stroke-opacity=".35" stroke-width="2.5"/><g stroke="#03045E" stroke-opacity=".3" stroke-width="3.5" stroke-linecap="round"><path d="M0 0V-18M0 0L17.1 -5.6M0 0L10.6 14.6M0 0L-10.6 14.6M0 0L-17.1 -5.6"/></g><g fill="#03045E"><circle cx="0" cy="-12" r="2.8"/><circle cx="11.4" cy="-3.7" r="2.8"/><circle cx="7" cy="9.7" r="2.8"/><circle cx="-7" cy="9.7" r="2.8"/><circle cx="-11.4" cy="-3.7" r="2.8"/></g><circle r="6" fill="#03045E"/></g></g>';
}

/* ------------------------------------------------------------------ stage (road, posts, city, combis, bursts) */
const SV = $('#stageSvg');
const GY = 320;                         // ground contact line, stage coords (screen y = 1480)
const SVNS = 'http://www.w3.org/2000/svg';

let cityBlocks = '', CITY_P = 1500;
(function () {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let x = 0;
  while (x < 1500) { const w = 70 + rnd() * 110, h = 34 + rnd() * 120; cityBlocks += '<rect x="' + x.toFixed(0) + '" y="' + (GY - 14 - h).toFixed(0) + '" width="' + w.toFixed(0) + '" height="' + h.toFixed(0) + '" rx="10"/>'; x += w + 14 + rnd() * 40; }
  CITY_P = Math.round(x);
})();
const posts = [1, 2, 3, 4].map(n => '<g id="post' + n + '"><circle r="58" fill="#FBB02D" fill-opacity=".16"/><circle r="40" fill="#FBB02D" stroke="#fff" stroke-width="4.5"/><text x="0" y="14" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="800" font-size="44" fill="#03045E">' + n + '</text></g>').join('');
let bursts = '';
for (let k = 0; k < 5; k++) {
  bursts += '<g id="bu' + k + '"><circle class="ring" r="40" fill="none" stroke="#FBB02D" stroke-width="6"/>';
  for (let i = 0; i < 8; i++) bursts += '<path class="sp' + i + '" d="M0 -1 L.28 -.28 L1 0 L.28 .28 L0 1 L-.28 .28 L-1 0 L-.28 -.28Z" fill="' + (i % 2 ? '#FFF1D6' : '#FBB02D') + '"/>';
  bursts += '</g>';
}
SV.innerHTML =
  '<defs><linearGradient id="roadg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00002e" stop-opacity=".5"/><stop offset="1" stop-color="#00002e" stop-opacity="0"/></linearGradient>' +
  '<radialGradient id="sunglow"><stop offset="0" stop-color="#FBB02D" stop-opacity=".55"/><stop offset="1" stop-color="#FBB02D" stop-opacity="0"/></radialGradient>' + LM_SYMBOL + '</defs>' +
  '<g id="sunG"><circle r="170" fill="url(#sunglow)"/><g id="sunRays" stroke="#FBB02D" stroke-width="7" stroke-linecap="round"></g><circle r="46" fill="#FBB02D"/><circle r="46" fill="none" stroke="#FFF1D6" stroke-width="4"/></g>' +
  '<g id="city" fill="rgba(140,168,255,.075)"><g>' + cityBlocks + '</g><g transform="translate(' + CITY_P + ' 0)">' + cityBlocks + '</g></g>' +
  '<rect x="-40" y="' + (GY - 14) + '" width="1160" height="150" fill="url(#roadg)"/>' +
  '<path d="M-40 ' + (GY - 14) + 'H1120" stroke="rgba(255,255,255,.18)" stroke-width="2.5"/>' +
  '<line id="dash" x1="-60" x2="1140" y1="' + (GY + 56) + '" y2="' + (GY + 56) + '" stroke="#FBB02D" stroke-width="7" stroke-linecap="round" stroke-dasharray="34 30" opacity=".85"/>' +
  '<g id="posts" transform="translate(0 ' + (GY + 56) + ')">' + posts + '</g>' +
  '<g id="comb2">' + combiMarkup('b', LIFTME) + '</g>' +
  '<g id="comb1">' + combiMarkup('a', LIFTME) + '</g>' +
  '<g id="bursts">' + bursts + '</g>';
$('#sunRays').innerHTML = Array.from({ length: 12 }, (_, i) => '<line x1="0" y1="-62" x2="0" y2="-84" transform="rotate(' + i * 30 + ')"/>').join('');
const cityG = $('#city');

function bindCombi(p, rootId, brand) {
  const g = id => document.getElementById(p + id);
  return { root: document.getElementById(rootId), rim: (brand || LIFTME).rim, rev: g('rev'), band: g('band'), badge: g('badge'), sign: g('sign'), rails: g('rails'), caseA: g('caseA'), caseB: g('caseB'), rack: g('rack'),
    pin: g('pin'), rings: g('rings'), heart: g('heart'), bob: g('bob'), puffs: g('puffs'), rim0: g('rim0'), rim1: g('rim1'), wr0: g('wr0'), wr1: g('wr1'),
    heads: HEAD_X.map((_, i) => g('h' + i)) };
}
const A = bindCombi('a', 'comb1', LIFTME), B = bindCombi('b', 'comb2', LIFTME);

/* the amber "paint sweep" streak lives on combi A's body clip; add a gloss streak element */
(function () {
  const s = document.createElementNS(SVNS, 'polygon'); s.setAttribute('points', '0,52 34,52 6,206 -28,206'); s.setAttribute('fill', '#fff'); s.setAttribute('fill-opacity', '.42'); s.id = 'streak';
  const gg = document.createElementNS(SVNS, 'g'); gg.setAttribute('clip-path', 'url(#abody)'); gg.appendChild(s);
  A.bob.insertBefore(gg, A.bob.children[3]);
})();
const streak = $('#streak');

/* puffs of smoke at the exhaust while rolling */
function makePuffs(c) { c.puffs.innerHTML = Array.from({ length: 4 }, () => '<circle r="8" fill="#C9D3F5"/>').join(''); return Array.from(c.puffs.children); }
const puffA = makePuffs(A), puffB = makePuffs(B);
function puffs(list, t, speed) {
  list.forEach((c, k) => {
    const ph = ((t * 1.7 + k / 4) % 1);
    c.setAttribute('cx', (16 - ph * 78).toFixed(1)); c.setAttribute('cy', (236 - ph * 22).toFixed(1));
    c.setAttribute('r', (6 + ph * 15).toFixed(1)); c.setAttribute('opacity', ((1 - ph) * .34 * speed).toFixed(3));
  });
}

/* world distance W(t): camera follows the combi; posts, road and city scroll by it */
const WT = []; (function () {
  const dt = 1 / 120; let w = 0;
  const v = t => t < 3 ? 0 : t < 4 ? 230 * sm(prog(t, 3, 4)) : t < Tm(24.6) ? 230 : t < Tm(26.4) ? 230 * (1 - sm(prog(t, Tm(24.6), Tm(26.4)))) : 0;
  for (let i = 0; i <= T.end * 120 + 120; i++) { WT.push(w); w += v(i * dt) * dt; }
})();
const W = t => { const f = clamp(t, 0, T.end) * 120, i = Math.floor(f), r = f - i; return lerp(WT[i], WT[Math.min(i + 1, WT.length - 1)], r); };
const WUP = T.up.map(W);

/* combi centre x (stage coords) over time, scale, and the second combi's arrival */
const x1 = t => (t < 1 ? 540 - 760 * (1 - eo3(t)) : 540) + 202 * eio(prog(t, Tm(24.9), Tm(25.9)));
const s1 = t => lerp(1.0, .78, eio(prog(t, Tm(24.9), Tm(25.9))));
const x2 = t => lerp(-330, 280, eo3(prog(t, Tm(25.05), Tm(26.5))));

function drawCombi(c, p, t, o) {
  /* o: {x, s, paint, band, badge, sign, pin, rack, heads, heart, rotDist, speed, idle} */
  c.root.setAttribute('transform', 'translate(' + (o.x - 280 * o.s).toFixed(2) + ' ' + ((o.gy == null ? GY : o.gy) - 250 * o.s).toFixed(2) + ') scale(' + o.s.toFixed(4) + ')');
  c.rev.setAttribute('width', (o.paint * 600).toFixed(1));
  c.band.setAttribute('width', (o.band * 600).toFixed(1));
  const rim = mix('#C7CBDC', c.rim, o.paint); c.rim0.setAttribute('fill', rim); c.rim1.setAttribute('fill', rim);
  const ang = o.rotDist / 34 * 180 / Math.PI;
  c.wr0.setAttribute('transform', 'rotate(' + ang.toFixed(2) + ')'); c.wr1.setAttribute('transform', 'rotate(' + ang.toFixed(2) + ')');
  const bob = Math.sin(t * 22) * (.5 + 1.1 * o.speed) + Math.sin(t * 7.3) * .8 * o.speed;
  c.bob.setAttribute('transform', 'translate(0 ' + bob.toFixed(2) + ')');
  const sc = (el, cx, cy, k) => { el.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') scale(' + Math.max(k, .0001).toFixed(3) + ') translate(' + -cx + ' ' + -cy + ')'); el.style.opacity = k > .001 ? 1 : 0; };
  sc(c.badge, 300, 160, o.badge); sc(c.sign, 342, 52, o.sign);
  /* pin: drops in from above, hovers, pulses */
  const pinY = -6 - (1 - o.pin) * 150 + Math.sin(t * 3.2) * 5;
  c.pin.setAttribute('transform', 'translate(342 ' + pinY.toFixed(1) + ')'); c.pin.style.opacity = o.pin > .01 ? clamp(o.pin * 3) : 0;
  if (o.pin > .01) {
    c.rings.innerHTML = [0, .5].map(d => { const ph = (t * .9 + d) % 1; return '<ellipse cx="0" cy="3" rx="' + (10 + ph * 46).toFixed(1) + '" ry="' + (4 + ph * 15).toFixed(1) + '" fill="none" stroke="#FBB02D" stroke-width="3.5" opacity="' + ((1 - ph) * .85).toFixed(2) + '"/>'; }).join('');
  }
  /* roof rack + suitcases drop on */
  const rk = o.rack; c.rails.style.opacity = clamp(rk.rails * 3); c.rails.setAttribute('transform', 'translate(' + (1 - rk.rails) * -40 + ' 0)');
  const dropY = (k) => (1 - k) * -230;
  const sqz = k => (k > .86 && k < 1 ? 1 - Math.sin((k - .86) / .14 * Math.PI) * .07 : 1);
  c.caseA.setAttribute('transform', 'translate(0 ' + dropY(rk.a).toFixed(1) + ')'); c.caseA.style.opacity = clamp(rk.a * 5);
  c.caseB.setAttribute('transform', 'translate(0 ' + dropY(rk.b).toFixed(1) + ')'); c.caseB.style.opacity = clamp(rk.b * 5);
  /* families on board */
  c.heads.forEach((h, i) => { const k = o.heads[i]; h.setAttribute('transform', 'translate(0 ' + ((1 - k) * 34).toFixed(1) + ')'); h.style.opacity = k > .001 ? 1 : 0; });
  const hs = o.heart; c.heart.setAttribute('transform', 'translate(190 ' + (-46 - (1 - Math.min(hs, 1)) * -30 + Math.sin(t * 3.6) * 4).toFixed(1) + ') scale(' + Math.max(hs, .0001).toFixed(3) + ')'); c.heart.style.opacity = hs > .001 ? 1 : 0;
}

function drawBursts(t) {
  const times = [T.up[0], T.up[1], T.up[2], T.up[3], Tm(26.5)];
  times.forEach((t0, k) => {
    const g = $('#bu' + k), p = (t - t0) / .95;
    if (p < 0 || p > 1) { g.style.display = 'none'; return; }
    g.style.display = '';
    const cx = k === 4 ? 540 : 540, cy = GY - 110, R = k === 4 ? 260 : 170;
    g.setAttribute('transform', 'translate(' + cx + ' ' + cy + ')');
    const ring = g.querySelector('.ring'), e = eo3(p);
    ring.setAttribute('r', (50 + R * e).toFixed(1)); ring.setAttribute('stroke-width', (7 * (1 - p)).toFixed(2)); ring.setAttribute('opacity', (1 - p).toFixed(2));
    for (let i = 0; i < 8; i++) {
      const a = (i * 45 + k * 17) * Math.PI / 180, d = (R * .5 + R * .85 * e) * (i % 2 ? .85 : 1.05), s = (i % 2 ? 11 : 17) * (1 - p * .55) * (k === 4 ? 1.25 : 1);
      const sp = g.querySelector('.sp' + i);
      sp.setAttribute('transform', 'translate(' + (Math.cos(a) * d).toFixed(1) + ' ' + (Math.sin(a) * d * .8).toFixed(1) + ') rotate(' + (p * 90) + ') scale(' + s.toFixed(1) + ')');
      sp.setAttribute('opacity', clamp(1.4 - p * 1.4).toFixed(2));
    }
  });
}

/* ------------------------------------------------------------------ Move 1, beat B: three example operator brands */
$('#bcards').innerHTML = OPERATORS.map((b, i) =>
  '<div class="bcard" id="bc' + i + '" style="left:' + (65 + i * 330) + 'px;--bacc:' + b.accent + ';--bink:' + b.accentInk + ';">' +
    '<div class="bc-tile" style="background:' + b.tint + '"><svg viewBox="0 0 290 156" width="290" height="156" xmlns="http://www.w3.org/2000/svg">' +
      '<line x1="14" x2="276" y1="148" y2="148" stroke="' + b.ink + '" stroke-opacity=".2" stroke-width="3" stroke-linecap="round" stroke-dasharray="14 12"/>' +
      '<g id="cg' + i + '">' + combiMarkup('c' + i, b) + '</g></svg></div>' +
    '<div class="bc-id"><svg class="bc-emb" viewBox="-30 -30 60 60" width="64" height="64">' + emblemInner(b, 28) + '</svg>' +
      '<div class="bc-nm"><b>' + b.n1 + '</b><small>' + b.n2 + '</small></div></div>' +
    '<div class="bc-url"><span class="ic" data-ic="lock"></span>' + b.slug + '.liftme.co.za</div>' +
    '<div class="bc-btn">Get a quote</div>' +
  '</div>').join('');
document.querySelectorAll('#bcards [data-ic]').forEach(el => { el.innerHTML = icon(el.dataset.ic); });
const C = OPERATORS.map((b, i) => bindCombi('c' + i, 'cg' + i, b));

/* ------------------------------------------------------------------ scene setup */
const hl = { h0: wrapWords($('#hl0')), h1: wrapWords($('#hl1')), h2: wrapWords($('#hl2')), h3: wrapWords($('#hl3')), h4: wrapWords($('#hl4')) };

/* S0 chat bubbles */
const MSG = [
  { n: 'Thandi M.', c: '#C2410C', tx: 'Is the combi coming?', t: .55 },
  { n: 'Pieter V.', c: '#1D4ED8', tx: 'Aiden’s sick today!', t: 1.0 },
  { n: 'Ayesha K.', c: '#0F766E', tx: 'Can you fetch Zoe at 1?', t: 1.45 },
  { me: true, tx: 'Running 10 min late', t: 1.9 },
  { n: 'Thandi M.', c: '#C2410C', tx: 'WHERE IS MY CHILD??', t: 2.3 }
];
const chatBody = $('#chatBody');
chatBody.innerHTML = MSG.map(m => '<div class="bub' + (m.me ? ' me' : '') + '">' + (m.n ? '<small style="color:' + m.c + '">' + m.n + '</small>' : '') + '<span>' + m.tx + '</span></div>').join('');
const bubs = Array.from(chatBody.children); const bubH = bubs.map(b => b.offsetHeight);
const UNREAD = [[0, 0], [.55, 9], [1.0, 31], [1.45, 62], [1.9, 104], [2.3, 147]];

/* S2 weekday chips */
$('#days').innerHTML = ['M', 'T', 'W', 'T', 'F'].map(d => '<div class="day">' + d + '</div>').join('');
const days = Array.from($('#days').children);

/* taps */
const tap = $('#tap'), tapR = $('#tapR');
function drawTap(t, pts, pressAt) {
  /* pts: [[t, x, y, opacity]]; pressAt: time of the press */
  const first = pts[0][0], last = pts[pts.length - 1][0];
  if (t < first || t > last) return false;
  let i = 0; while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
  const a = pts[i], b = pts[i + 1], k = eio(prog(t, a[0], b[0]));
  const x = lerp(a[1], b[1], k), y = lerp(a[2], b[2], k), o = lerp(a[3], b[3], k);
  const press = pressAt != null ? Math.sin(clamp((t - pressAt) / .2) * Math.PI) : 0;
  tap.style.opacity = o; tap.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + (1 - .2 * press) + ')';
  if (pressAt != null) {
    const r = prog(t, pressAt, pressAt + .55);
    tapR.style.opacity = r > 0 && r < 1 ? (1 - r) * .95 : 0; tapR.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + (1 + r * 2.2) + ')';
  }
  return true;
}

/* S3/S4 geometry that depends on layout */
const geo = {};
function measure() {
  geo.req = centerOf($('#reqBtn')); geo.acc = centerOf($('#accBtn')); geo.call = centerOf($('#callBtn'));
}

/* ------------------------------------------------------------------ the frame function */
let lastT = -1;
function seek(t) {
  lastT = t;
  /* background drift */
  $('#grid').style.transform = 'rotate(-12deg) translate(' + (-t * 6).toFixed(1) + 'px,' + (t * 4).toFixed(1) + 'px)';

  /* header */
  $('#logo').style.opacity = eo3(prog(t, .05, .5));
  const pillP = eo3(prog(t, 3.0, 3.45)); const pill = $('#pill'); pill.style.opacity = pillP; pill.style.transform = 'translateY(' + (1 - pillP) * -14 + 'px)';
  const step = t < T.s2[0] ? 1 : t < T.s3[0] ? 2 : t < T.s4[0] ? 3 : 4;
  Array.from(pill.querySelectorAll('.d')).forEach((d, i) => { d.classList.toggle('on', i < step); d.classList.toggle('cur', i === step - 1 && t < T.s5[0]); });
  $('#pillN').innerHTML = '<em>' + step + '</em>/4';

  const dist = W(t);

  /* ---------------- S0 hook */
  if (sceneOn('#s0', T.s0[0], T.s0[1], t, .26)) {
    words(hl.h0, t, .05, .06, .42);
    pop($('#chat'), eo3(prog(t, .2, .75)), { y: 60, s: .96 });
    /* latest message shakes the card, badge counts up */
    let last = -1, shake = 0; MSG.forEach((m, i) => { if (t >= m.t) last = i; });
    if (last >= 0) { const d = t - MSG[last].t; shake = Math.sin(d * 62) * 1.3 * Math.exp(-d * 8); }
    $('#chat').style.transform += ' rotate(' + shake.toFixed(2) + 'deg)';
    let u = 0; for (let i = 0; i < UNREAD.length - 1; i++) { if (t >= UNREAD[i][0]) u = lerp(UNREAD[i][1], UNREAD[i + 1][1], eo3(prog(t, UNREAD[i][0], UNREAD[i][0] + .28))); }
    if (t >= UNREAD[UNREAD.length - 1][0] + .28) u = 147;
    const ub = $('#unread'); ub.textContent = Math.round(u);
    const bump = last >= 0 ? 1 + .18 * Math.exp(-(t - MSG[last].t) * 9) : 1; ub.style.transform = 'scale(' + bump.toFixed(3) + ')'; ub.style.opacity = prog(t, .45, .6);
    /* bubbles stack from the bottom */
    let y = 328 - 20;
    for (let j = MSG.length - 1; j >= 0; j--) {
      const v = eo3(prog(t, MSG[j].t, MSG[j].t + .3)); const h = bubH[j];
      y -= (h + 14) * v; const b = bubs[j];
      b.style.top = y.toFixed(1) + 'px'; b.style.opacity = v; b.style.transform = 'scale(' + lerp(.8, 1, eob(prog(t, MSG[j].t, MSG[j].t + .3))) + ')';
    }
  }

  /* ---------------- S1 look like your own company: the portal, then three example brands */
  if (sceneOn('#s1', T.s1[0], T.s1[1], t)) {
    const a = T.s1[0];
    pop($('#k1'), eob(prog(t, a, a + .4)), { y: 20, s: .8 });
    words(hl.h1, t, a + .12, .065, .46);
    /* beat A: your logo on your own web address */
    const br = $('#br'), bp = eo3(prog(t, a + .45, a + 1.0)), bx = eio(prog(t, T.split - .35, T.split));
    br.style.opacity = bp * (1 - bx); br.style.transform = 'translateY(' + ((1 - bp) * 70 - bx * 36) + 'px) scale(' + lerp(.96, 1, bp) + ')';
    br.style.visibility = t < T.split + .02 ? 'visible' : 'hidden';
    const full = 'yourcompany.liftme.co.za', n = Math.floor(prog(t, 3.9, 5.0) * full.length + 1e-6);
    $('#urlTxt').innerHTML = '<b style="font-weight:800">' + full.slice(0, Math.min(n, 11)) + '</b><span class="dom">' + (n > 11 ? full.slice(11, n) : '') + '</span>';
    $('#urlCur').style.opacity = t < 5.3 && (n < full.length || Math.floor(t * 2.6) % 2 === 0) ? 1 : 0;
    $('#logoPh').style.opacity = 1 - prog(t, 5.0, 5.15);
    const ep = eob(prog(t, 5.1, 5.5)); $('#emb').style.opacity = ep > .001 ? 1 : 0; $('#emb').style.transform = 'scale(' + Math.max(ep, .001) + ')';
    $('#emb').style.boxShadow = '0 0 0 6px var(--acc)' + (t > 5.45 && t < 6.15 ? ', 0 0 0 ' + (6 + 26 * prog(t, 5.45, 6.15)) + 'px rgba(251,176,45,' + (.45 * (1 - prog(t, 5.45, 6.15))).toFixed(2) + ')' : '');
    pop($('#pInfo'), eo3(prog(t, 5.25, 5.7)), { y: 18, s: 1 });
    pop($('#pbQ').parentNode, eo3(prog(t, 5.6, 6.0)), { y: 18, s: 1 });
    ['#cr0', '#cr1', '#cr2'].forEach((id, i) => pop($(id), eob(prog(t, 5.35 + i * .3, 5.85 + i * .3)), { x: 50, y: 0, s: .96 }));

    /* beat B: the same idea for other operators, each in their own colours */
    Array.from($('#caps').children).forEach((el, i) => pop(el, eob(prog(t, T.split + .25 + i * .22, T.split + .7 + i * .22)), { y: 16, s: .85 }));
    OPERATORS.forEach((b, i) => {
      const c0 = T.split + .35 + i * .3, card = $('#bc' + i);
      pop(card, eo3(prog(t, c0, c0 + .5)), { y: 70, s: .95 });
      const dk = eo3(prog(t, c0 + .15, c0 + .95)), S = .5, x = lerp(-190, 145, dk);
      drawCombi(C[i], 'c' + i, t + i * .37, { x, s: S, gy: 140, paint: 1, band: 1, badge: 1, sign: 1, pin: 0, rack: { rails: 0, a: 0, b: 0 }, heads: [0, 0, 0, 0, 0], heart: 0, rotDist: (x + 190) / S, speed: dk > 0 && dk < .995 ? .8 : 0 });
      pop(card.querySelector('.bc-emb'), eob(prog(t, c0 + .6, c0 + 1.0)), { y: 0, s: .3 });
      pop(card.querySelector('.bc-nm'), eo3(prog(t, c0 + .7, c0 + 1.1)), { y: 14, s: 1 });
      pop(card.querySelector('.bc-url'), eo3(prog(t, c0 + .85, c0 + 1.25)), { y: 14, s: 1 });
      pop(card.querySelector('.bc-btn'), eo3(prog(t, c0 + 1.0, c0 + 1.4)), { y: 14, s: 1 });
    });
  }

  /* Scenes 2-4 and their upgrades keep their original authored times; ou is the original-timeline clock. */
  const ou = Om(t);

  /* ---------------- S2 one system */
  if (sceneOn('#s2', T.s2[0], T.s2[1], t)) {
    const a = 9;
    pop($('#k2'), eob(prog(ou, a, a + .4)), { y: 20, s: .8 });
    words(hl.h2, ou, a + .12, .065, .46);
    pop($('#rc0'), eo3(prog(ou, 9.55, 10.0)), { y: 60, s: .96 });
    days.forEach((d, i) => {
      const k = eob(prog(ou, 10.0 + i * .12, 10.3 + i * .12)); const on = ou >= 10.0 + i * .12;
      d.style.background = on ? 'var(--amber)' : ''; d.style.color = on ? 'var(--navy-700)' : '';
      d.style.transform = 'scale(' + (on ? lerp(.7, 1, k) : 1) + ')';
    });
    const cn0 = $('#cn0'); cn0.style.transform = 'scaleY(' + eo3(prog(ou, 10.55, 10.8)) + ')'; cn0.style.opacity = ou > 10.5 ? 1 : 0;
    pop($('#rc1'), eo3(prog(ou, 10.85, 11.3)), { y: 60, s: .96 });
    pop($('#lg0'), eob(prog(ou, 11.35, 11.7)), { x: 30, y: 0, s: .9 });
    pop($('#lg1'), eob(prog(ou, 11.8, 12.15)), { x: 30, y: 0, s: .9 });
    const cn1 = $('#cn1'); cn1.style.transform = 'scaleY(' + eo3(prog(ou, 12.2, 12.45)) + ')'; cn1.style.opacity = ou > 12.15 ? 1 : 0;
    pop($('#rc2'), eo3(prog(ou, 12.45, 12.9)), { y: 60, s: .96 });
    $('#invAmt').textContent = fmtR(1667.5 * eo3(prog(ou, 12.95, 13.7)));
    pop($('#invTag'), eob(prog(ou, 13.65, 14.0)), { y: 8, s: .7 });
  }

  /* ---------------- S3 off season */
  if (sceneOn('#s3', T.s3[0], T.s3[1], t)) {
    const a = 15;
    pop($('#k3'), eob(prog(ou, a, a + .4)), { y: 20, s: .8 });
    words(hl.h3, ou, a + .12, .065, .46);
    pop($('#pc'), eo3(prog(ou, a + .5, a + 1.0)), { y: 60, s: .96 });
    /* request button: tap at 16.05 */
    const rb = $('#reqBtn'), sent = ou >= 16.15;
    rb.style.background = sent ? 'var(--tone-mint)' : 'var(--navy-700)'; rb.style.color = sent ? '#0B5C36' : '#fff';
    $('#reqTx').textContent = sent ? 'Sent' : 'Request lift'; setIcon($('#reqIc'), sent ? 'check' : 'send');
    rb.style.transform = 'scale(' + (1 - .06 * Math.sin(clamp((ou - 16.05) / .2) * Math.PI)) + ')';
    /* request travels to the operator */
    const dd = $('#dd'), dp = prog(ou, 16.3, 16.75);
    dd.style.opacity = dp > 0 && dp < 1 ? 1 : 0; dd.style.top = (lerp(814, 852, eio(dp)) - 8) + 'px';
    const oc = $('#oc'); pop(oc, eob(prog(ou, 16.75, 17.2)), { y: 50, s: .94 });
    $('#bell').style.transform = 'rotate(' + (Math.sin((ou - 16.85) * 40) * 16 * Math.exp(-(ou - 16.85) * 5) * (ou > 16.85 ? 1 : 0)).toFixed(1) + 'deg)';
    /* accept: tap at 17.9 */
    const acc = $('#accBtn'), ap = eio(prog(ou, 18.0, 18.35));
    acc.style.width = lerp(560, 824, ap) + 'px';
    acc.style.background = mix('#FBB02D', '#C5EFD3', ap); acc.style.color = mix('#03045E', '#0B5C36', ap);
    acc.style.boxShadow = ap > .5 ? 'none' : '';
    $('#accTx').textContent = ou >= 18.1 ? 'Accepted · Thabo D. assigned' : 'Accept';
    acc.style.transform = 'scale(' + (1 - .05 * Math.sin(clamp((ou - 17.9) / .2) * Math.PI)) + ')';
    $('#decBtn').style.opacity = 1 - prog(ou, 17.95, 18.2);
    $('#ocT').textContent = ou >= 18.1 ? 'Lift accepted' : 'New lift request';
  }

  /* ---------------- S4 client risk */
  if (sceneOn('#s4', T.s4[0], T.s4[1], t)) {
    const a = 20;
    pop($('#k4'), eob(prog(ou, a, a + .4)), { y: 20, s: .8 });
    words(hl.h4, ou, a + .12, .065, .46);
    pop($('#r1'), eo3(prog(ou, 20.55, 21.05)), { y: 60, s: .96 });
    pop($('#r2'), eo3(prog(ou, 20.85, 21.35)), { y: 60, s: .96 });
    pop($('#r3'), eo3(prog(ou, 21.15, 21.65)), { y: 60, s: .96 });
    const gl = ou > 21.5 && ou < 22.9 ? .5 + .5 * Math.sin((ou - 21.5) * 6 - Math.PI / 2) : 0;
    $('#r1').style.boxShadow = '0 0 0 ' + (gl * 12).toFixed(1) + 'px rgba(251,176,45,' + (.32 * gl).toFixed(3) + '), 0 38px 70px -30px rgba(0,0,40,.7)';
    const calling = ou >= 23.12, cb = $('#callBtn');
    $('#callTx').textContent = calling ? 'Calling…' : 'Call first';
    cb.style.background = calling ? '#0B7A4B' : '';
    cb.style.transform = 'scale(' + (1 - .06 * Math.sin(clamp((ou - 23.0) / .2) * Math.PI)) + ')';
    cb.style.boxShadow = calling ? '0 0 0 ' + (8 * (.5 + .5 * Math.sin((ou - 23.12) * 9))).toFixed(1) + 'px rgba(11,122,75,.28)' : '';
  }

  /* ---------------- S5 close */
  if (sceneOn('#s5', T.s5[0], T.s5[1] + 1, t, .01)) {
    const a = T.s5[0];
    pop($('#price'), eob(prog(t, a + .05, a + .55)), { y: 40, s: .88 });
    pop($('#pills'), eo3(prog(t, a + .3, a + .75)), { y: 30, s: .96 });
    const cp = eob(prog(t, a + .5, a + 1.0)); const pulse = t > a + 1.3 ? 1 + .018 * Math.sin((t - a - 1.3) * 6.5) : 1;
    $('#cta').style.opacity = clamp(cp * 3); $('#cta').style.transform = 'translateY(' + (1 - cp) * 50 + 'px) scale(' + lerp(.9, 1, cp) * pulse + ')';
    pop($('#siteU'), eo3(prog(t, a + .9, a + 1.35)), { y: 24, s: 1 });
    pop($('#siteT'), eo3(prog(t, a + 1.15, a + 1.65)), { y: 24, s: 1 });
  }

  /* ---------------- taps */
  tap.style.opacity = 0; tapR.style.opacity = 0;
  if (ou > 15 && ou < 20) {
    drawTap(ou, [[15.7, 930, 880, 0], [15.82, 910, 870, 1], [16.02, geo.req[0] + 14, geo.req[1] + 16, 1], [16.42, geo.req[0] + 14, geo.req[1] + 16, 0]], 16.05) ||
    drawTap(ou, [[17.35, 880, 1010, 0], [17.5, 860, 1000, 1], [17.9, geo.acc[0] + 170, geo.acc[1] + 12, 1], [18.18, geo.acc[0] + 170, geo.acc[1] + 12, 0]], 17.9);
  } else if (ou > 22 && ou < 24) {
    drawTap(ou, [[22.45, 960, 880, 0], [22.6, 930, 860, 1], [23.0, geo.call[0] + 10, geo.call[1] + 14, 1], [23.3, geo.call[0] + 10, geo.call[1] + 14, 0]], 23.0);
  }

  /* ---------------- the stage: road, posts, combis */
  $('#dash').setAttribute('stroke-dashoffset', (dist % 64).toFixed(2));
  cityG.setAttribute('transform', 'translate(' + (-((dist * .22) % CITY_P)).toFixed(1) + ' 0)');
  for (let n = 1; n <= 4; n++) {
    const px = 540 + (WUP[n - 1] - dist);
    $('#post' + n).setAttribute('transform', 'translate(' + px.toFixed(1) + ' 0)');
  }
  /* sun for the holidays */
  const sunP = eo3(prog(ou, 17.8, 18.6)) * (1 - eio(prog(ou, 19.7, 20.5)));
  const sg = $('#sunG'); sg.setAttribute('transform', 'translate(170 ' + (96 + (1 - eo3(prog(ou, 17.8, 18.6))) * 60) + ') scale(' + (.6 + .4 * sunP).toFixed(3) + ')'); sg.style.opacity = sunP;
  $('#sunRays').setAttribute('transform', 'rotate(' + (t * 18).toFixed(1) + ')');

  /* combi A upgrades */
  const paint = eio(prog(t, 4.2, 5.35)), band = eio(prog(t, 5.25, 5.85)), badge = eob(prog(t, 5.85, 6.3)), sign = eob(prog(t, 5.95, 6.4));
  const pinK = eob(prog(ou, 13.55, 14.05));
  const rkp = (a0, a1) => { const k = prog(ou, a0, a1); return k <= 0 ? 0 : (k >= 1 ? 1 : eob(k)); };
  const rk = { rails: eo3(prog(ou, 17.9, 18.25)), a: rkp(18.0, 18.55), b: rkp(18.2, 18.7) };
  const heads = HEAD_X.map((_, i) => rkp(23.35 + i * .13, 23.75 + i * .13));
  const heart = eob(prog(ou, 23.9, 24.35));
  const X1 = x1(t), S1 = s1(t);
  const dt = 1 / 60, v1 = ((x1(t + dt) - x1(t - dt)) / (2 * dt)) + (W(t + dt) - W(t - dt)) / (2 * dt);
  /* wheel rotation uses distance travelled over the ground: world scroll + screen shift since t=0 */
  const rotA = dist + (X1 - x1(0));
  drawCombi(A, 'a', t, { x: X1, s: S1, paint, band, badge, sign, pin: pinK, rack: rk, heads, heart, rotDist: rotA, speed: clamp(Math.abs(v1) / 230) });
  puffs(puffA, t, clamp(Math.abs(v1) / 230));

  /* combi B arrives in the close */
  const comb2 = $('#comb2'); const X2 = x2(t);
  if (t < Tm(25.0)) { comb2.style.display = 'none'; } else {
    comb2.style.display = '';
    const v2 = ((x2(t + dt) - x2(t - dt)) / (2 * dt)) + (W(t + dt) - W(t - dt)) / (2 * dt);
    drawCombi(B, 'b', t + 1.3, { x: X2, s: .78, paint: 1, band: 1, badge: 1, sign: 1, pin: 0, rack: { rails: 0, a: 0, b: 0 }, heads: [0, 0, 0, 0, 0], heart: 0, rotDist: dist + (X2 - x2(Tm(25.05))), speed: clamp(Math.abs(v2) / 230) });
    puffs(puffB, t, clamp(Math.abs(v2) / 230));
  }
  drawBursts(t);
}

/* ------------------------------------------------------------------ audio cue sheet (read by render.mjs -> audio.py) */
function audioEvents() {
  const E = [], add = (t, k, v) => E.push({ t: +t.toFixed(3), k, v: v == null ? 0 : v });
  /* hook: group chat */
  MSG.forEach((m, i) => add(m.t, m.me ? 'send' : 'ping', i));
  /* scene changes */
  [T.s1[0], T.split, T.s2[0], T.s3[0], T.s4[0], T.s5[0]].forEach(t => add(t, 'whoosh'));
  [T.s1[0], T.s2[0], T.s3[0], T.s4[0]].forEach(t => add(t + .1, 'pop'));
  /* Move 1, beat A */
  for (let i = 0; i < 24; i++) add(3.9 + i / 24 * 1.1, 'tick', i);
  add(4.2, 'swish', 1.15); add(5.25, 'swish', .6);
  add(3.45, 'pop-s'); add(5.1, 'pop-big'); [5.35, 5.65, 5.95].forEach(t => add(t, 'pop-s'));
  T.up.forEach((t, i) => add(t, 'chime', i));
  /* Move 1, beat B: three example brands */
  [0, 1, 2].forEach(i => { add(T.split + .25 + i * .22, 'pop-s'); add(T.split + .35 + i * .3, 'pop'); add(T.split + .55 + i * .3, 'drive', i); add(T.split + .95 + i * .3, 'pop-s'); });
  /* Move 2 */
  add(Tm(9.55), 'pop'); for (let i = 0; i < 5; i++) add(Tm(10.0 + i * .12), 'mallet', i);
  add(Tm(10.85), 'pop'); add(Tm(11.35), 'check'); add(Tm(11.8), 'check');
  add(Tm(12.45), 'pop'); add(Tm(12.95), 'shimmer', Tm(13.7) - Tm(12.95)); add(Tm(13.65), 'ding'); add(Tm(13.75), 'drop');
  /* Move 3 */
  add(Tm(15.7), 'pop'); add(Tm(16.05), 'click'); add(Tm(16.3), 'send'); add(Tm(16.75), 'pop'); add(Tm(16.85), 'notif');
  add(Tm(17.9), 'click'); add(Tm(18.1), 'success'); add(Tm(17.8), 'sun'); add(Tm(18.5), 'thud', 0); add(Tm(18.65), 'thud', 1);
  /* Move 4 */
  add(Tm(20.55), 'pop'); add(Tm(20.85), 'pop'); add(Tm(21.15), 'pop');
  add(Tm(23.0), 'click'); add(Tm(23.12), 'ring');
  for (let i = 0; i < 5; i++) add(Tm(23.35 + i * .13) + .15, 'pop-s');
  add(Tm(23.9) + .2, 'pop');
  /* close */
  add(T.s5[0] + .1, 'pop'); add(T.s5[0] + .4, 'pop-s'); add(T.s5[0] + .75, 'pop-big');
  add(Tm(25.05), 'arrive'); add(Tm(26.5), 'horn'); add(Tm(26.5), 'chime', 4);
  /* road ambience envelope */
  add(3.0, 'road-on'); add(Tm(24.6), 'road-off', Tm(26.4) - Tm(24.6));
  return { end: T.end, events: E.sort((a, b) => a.t - b.t) };
}

/* ------------------------------------------------------------------ boot */
const q = new URLSearchParams(location.search);
const rendering = q.has('render');
function fit() {
  if (rendering) return;
  const k = Math.min(innerWidth / 1080, innerHeight / 1920);
  const v = $('#viewport'); v.style.transform = 'scale(' + k + ')';
  document.body.style.width = '1080px'; document.body.style.height = '1920px';
}
window.addEventListener('resize', fit); fit();
function boot() {
  measure();
  window.seek = seek; window.T_END = T.end; window.AUDIO_EVENTS = audioEvents();
  if (q.has('t')) { seek(parseFloat(q.get('t'))); }
  else if (!rendering) { const t0 = performance.now(); (function loop() { seek(((performance.now() - t0) / 1000) % T.end); requestAnimationFrame(loop); })(); }
  else seek(0);
  window.READY = true;
}
(document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(boot));
})();
