// Génère les dessins à l'encre de Jam Club (fichiers SVG originaux) dans public/illustrations.
// Utilisation, depuis frontend-starter : node scripts/draw-illustrations.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'illustrations');
mkdirSync(OUT, { recursive: true });

const INK = '#141414';
const SEPIA = '#d4874a';
const SEPIA_DARK = '#b96a2e';
const PAPER = '#fdfaf4';

// Hasard reproductible : les mêmes dessins à chaque génération.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function cubic([p0, p1, p2, p3], t) {
  const u = 1 - t;
  return [0, 1].map(
    (i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i],
  );
}
const pathOf = ([a, b, c, d], dy = 0) =>
  `M${a[0]} ${a[1] + dy}C${b[0]} ${b[1] + dy} ${c[0]} ${c[1] + dy} ${d[0]} ${d[1] + dy}`;

// Portée : 5 lignes qui suivent une courbe de Bézier.
function staff(curve, gap = 8, width = 1.4, color = INK) {
  return [-2, -1, 0, 1, 2]
    .map((k) => `<path d="${pathOf(curve, k * gap)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`)
    .join('');
}

// Une note : noire, croche, blanche ou deux croches liées.
function note(x, y, { type = 'quarter', color = INK, size = 1, tilt = 0 } = {}) {
  const s = size;
  const head = (hx, hy, filled = true) =>
    `<ellipse cx="${hx}" cy="${hy}" rx="${6.6 * s}" ry="${4.6 * s}" transform="rotate(-22 ${hx} ${hy})" ${
      filled ? `fill="${color}"` : `fill="none" stroke="${color}" stroke-width="${2.2 * s}"`
    }/>`;
  const stemX = x + 5.6 * s;
  const top = y - 30 * s;
  const stem = (sx, from, to) => `<path d="M${sx} ${from}V${to}" stroke="${color}" stroke-width="${2 * s}" stroke-linecap="round"/>`;
  let g = '';
  if (type === 'pair') {
    const x2 = x + 20 * s;
    const y2 = y - 6 * s;
    g += head(x, y) + head(x2, y2);
    g += stem(stemX, y - 1, top) + stem(x2 + 5.6 * s, y2 - 1, top - 6 * s);
    g += `<path d="M${stemX - 1} ${top}L${x2 + 5.6 * s + 1} ${top - 6 * s}l0 ${6 * s}L${stemX - 1} ${top + 6 * s}Z" fill="${color}"/>`;
  } else {
    g += head(x, y, type !== 'half');
    g += stem(stemX, y - 1, top);
    if (type === 'eighth') {
      g += `<path d="M${stemX} ${top}c${2 * s} ${8 * s} ${12 * s} ${10 * s} ${9 * s} ${22 * s}c${2 * s} ${-9 * s} ${-5 * s} ${-12 * s} ${-9 * s} ${-14 * s}Z" fill="${color}"/>`;
    }
  }
  return tilt ? `<g transform="rotate(${tilt} ${x} ${y})">${g}</g>` : g;
}

// Éclaboussures d'encre autour d'un point.
function splatter(cx, cy, radius, count, seed, color = INK) {
  const r = rng(seed);
  let g = '';
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = radius * Math.sqrt(r());
    const size = (1 - d / radius) * 3.2 + r() * 1.6 + 0.6;
    g += `<circle cx="${(cx + Math.cos(a) * d).toFixed(1)}" cy="${(cy + Math.sin(a) * d).toFixed(1)}" r="${size.toFixed(1)}" fill="${color}"/>`;
  }
  return g;
}

// Clé de sol, dessinée d'un seul trait de plume (repère : environ 90 × 240).
function trebleClef(x, y, scale = 1, color = INK, width = 7) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">
    <path stroke-width="${width}" d="M26 217C38 233 66 225 62 199L42 27C38 3 62 -7 68 15C74 41 34 71 18 93C-4 123 -2 165 34 171C66 177 80 145 62 131C46 119 22 131 28 151C32 163 48 163 52 153"/>
    <circle cx="24" cy="213" r="${width * 1.35}" fill="${color}" stroke="none"/>
  </g>`;
}

// Filtre « encre » : déforme légèrement les bords, comme un trait fait à la main.
const inkFilter = (scale = 2.6, seed = 4) => `<defs><filter id="ink" x="-5%" y="-5%" width="110%" height="110%">
  <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="${seed}" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
</filter></defs>`;

function svg(name, w, h, body, filter = inkFilter()) {
  const content = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${filter}<g filter="url(#ink)">${body}</g></svg>\n`;
  writeFileSync(join(OUT, name), content);
}

/* ---------- 1. Clé de sol et portée qui s'envole ---------- */
{
  const curve = [[20, 190], [110, 120], [190, 230], [330, 70]];
  let b = staff(curve, 9, 1.5);
  b += trebleClef(54, 24, 0.95, INK, 7.5);
  const notes = [
    [0.42, 'quarter', INK],
    [0.56, 'eighth', INK],
    [0.7, 'pair', SEPIA_DARK],
    [0.86, 'quarter', INK],
  ];
  for (const [t, type, color] of notes) {
    const [x, y] = cubic(curve, t);
    b += note(x, y - 4, { type, color });
  }
  b += note(300, 48, { type: 'eighth', color: SEPIA, size: 0.9, tilt: 14 });
  b += note(262, 40, { type: 'quarter', color: INK, size: 0.7, tilt: -10 });
  b += splatter(305, 70, 26, 14, 7);
  b += splatter(40, 205, 18, 9, 11, SEPIA);
  svg('cle-de-sol.svg', 340, 250, b);
}

/* ---------- 2. Femme de profil, cheveux en portée ---------- */
{
  // La portée naît des cheveux (dessinée d'abord, pour passer dessous).
  const curve = [[150, 200], [80, 236], [40, 110], [0, 136]];
  let b = staff(curve, 7, 1.3);
  for (const [t, type, color] of [[0.4, 'quarter', INK], [0.62, 'pair', SEPIA_DARK], [0.86, 'eighth', INK]]) {
    const [x, y] = cubic(curve, t);
    b += note(x, y - 3, { type, color, size: 0.85 });
  }
  // Cheveux : une masse d'encre qui s'envole vers l'arrière.
  b += `<path fill="${INK}" d="M232 60C180 44 122 72 116 128C112 168 128 198 150 224C120 236 96 262 66 256C96 282 140 274 168 254C176 264 168 286 148 302C186 298 206 280 210 264C198 238 192 208 198 184C206 150 238 122 264 114C256 82 248 66 232 60Z"/>
  <path fill="${INK}" d="M168 62C126 50 92 76 58 62C82 94 124 90 150 84Z"/>
  <path fill="${INK}" d="M124 120C96 132 66 118 40 128C66 150 100 146 120 146Z"/>`;
  b += `<g fill="none" stroke="${INK}" stroke-linecap="round">
    <path stroke-width="2" d="M150 70C120 64 96 44 92 22"/>
    <path stroke-width="1.6" d="M118 136C92 150 64 150 44 168"/>
    <path stroke-width="1.8" d="M150 290C136 312 140 336 158 348"/>
  </g>`;
  // Visage : un seul trait de profil.
  b += `<g fill="none" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">
    <path stroke-width="3.2" d="M262 112C272 128 275 146 273 160C272 168 275 173 281 180C289 192 297 202 293 207C289 211 283 209 279 213C283 219 285 223 281 227C278 230 283 233 280 237C277 243 279 251 273 257C267 263 257 263 251 265"/>
    <path stroke-width="2.6" d="M252 265C252 292 262 320 280 350"/>
    <path stroke-width="2.6" d="M207 262C213 292 209 322 196 352"/>
    <path stroke-width="2.2" d="M196 352C222 362 256 362 280 350"/>
    <path stroke-width="2.4" d="M250 170C256 175 262 175 268 170"/>
    <path stroke-width="1.6" d="M254 174l-2 5M259 175l0 5M264 173l2 5"/>
    <path stroke-width="1.8" d="M276 231l-6 1"/>
  </g>`;
  // Notes qui montent au-dessus de la tête, et un petit cœur sépia.
  b += note(300, 92, { type: 'eighth', color: INK, size: 0.85, tilt: 10 });
  b += note(330, 58, { type: 'quarter', color: SEPIA, size: 0.75, tilt: -12 });
  b += note(286, 34, { type: 'pair', color: INK, size: 0.7, tilt: 8 });
  b += `<path fill="${SEPIA}" d="M356 112c-5-8-17-5-15 4c1 6 9 11 15 16c6-5 14-10 15-16c2-9-10-12-15-4z"/>`;
  b += splatter(60, 300, 30, 16, 21);
  b += splatter(340, 150, 14, 6, 5, SEPIA);
  svg('femme-notes.svg', 380, 370, b);
}

/* ---------- 3. Chef d'orchestre ---------- */
{
  let b = '';
  // Flaque d'encre au sol.
  b += `<path fill="${INK}" d="M88 404C120 392 230 390 268 402C292 410 250 418 200 416C150 420 70 414 88 404Z"/>`;
  b += splatter(80, 398, 26, 12, 3) + splatter(280, 396, 22, 10, 9);
  // Jambes et chaussures.
  b += `<g stroke="${INK}" stroke-linecap="round" fill="none">
    <path stroke-width="22" d="M160 262L146 392"/>
    <path stroke-width="22" d="M196 262L214 392"/>
  </g>
  <ellipse cx="138" cy="398" rx="20" ry="7" fill="${INK}"/>
  <ellipse cx="224" cy="398" rx="20" ry="7" fill="${INK}"/>`;
  // Habit à queue-de-pie.
  b += `<path fill="${INK}" d="M144 126Q172 112 200 126L208 250L226 350L192 300L178 262L162 300L124 350L140 250Z"/>`;
  // Bras gauche ouvert, main aux doigts écartés.
  b += `<path d="M150 136Q110 154 84 128" stroke="${INK}" stroke-width="18" stroke-linecap="round" fill="none"/>
  <g stroke="${INK}" stroke-width="4" stroke-linecap="round"><path d="M80 124l-14-8M80 122l-10-14M84 120l-2-16M86 122l6-14M78 130l-16 0"/></g>`;
  // Bras droit levé, baguette.
  b += `<path d="M196 134Q238 118 252 78" stroke="${INK}" stroke-width="18" stroke-linecap="round" fill="none"/>
  <circle cx="254" cy="70" r="10" fill="${INK}"/>
  <path d="M256 66L318 14" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  // Tête, cheveux en bataille, nœud papillon clair.
  b += `<rect x="163" y="104" width="16" height="22" fill="${INK}"/>
  <ellipse cx="172" cy="90" rx="23" ry="27" fill="${INK}"/>
  <path fill="${INK}" d="M192 76C190 58 174 52 160 58C148 50 134 54 122 46C130 60 138 64 140 70C128 68 118 74 106 72C120 84 138 86 152 90Z"/>
  <path fill="${PAPER}" d="M166 122l6 4l6-4v8l-6-4l-6 4z"/>`;
  // La musique jaillit de la baguette.
  b += `<path d="M318 14C350 40 340 90 300 112C270 128 286 170 320 172" fill="none" stroke="${SEPIA}" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/>`;
  b += note(336, 54, { type: 'eighth', color: INK, size: 0.9, tilt: 12 });
  b += note(304, 104, { type: 'pair', color: SEPIA_DARK, size: 0.85, tilt: -8 });
  b += note(326, 164, { type: 'quarter', color: INK, size: 0.8, tilt: 6 });
  b += splatter(322, 16, 14, 8, 13, SEPIA);
  svg('chef-orchestre.svg', 370, 425, b);
}

/* ---------- 4. Trio de jazz : contrebasse, saxophone, trompette ---------- */
function musician(x, ground, { lean = 0, arms = '', instrument = '', front = '' } = {}) {
  const body = `
    <g stroke="${INK}" stroke-linecap="round" fill="none"><path stroke-width="13" d="M-8 0L-5 -78"/><path stroke-width="13" d="M10 0L8 -78"/></g>
    <ellipse cx="-12" cy="-2" rx="12" ry="5" fill="${INK}"/><ellipse cx="16" cy="-2" rx="12" ry="5" fill="${INK}"/>
    <path fill="${INK}" d="M-22 -150Q0 -160 22 -150L27 -72Q2 -62 -24 -72Z"/>
    <rect x="-5" y="-162" width="10" height="14" fill="${INK}"/>
    <circle cx="2" cy="-170" r="13" fill="${INK}"/>
    <ellipse cx="2" cy="-180" rx="22" ry="4.5" fill="${INK}"/>
    <path fill="${INK}" d="M-11 -181L-9 -197Q2 -202 15 -197L16 -181Z"/>
    <path d="M-10 -184H15" stroke="${SEPIA}" stroke-width="2.4"/>`;
  return `<g transform="translate(${x} ${ground}) rotate(${lean})">${instrument}${body}${arms}${front}</g>`;
}
{
  let b = `<path d="M10 272C120 266 360 266 470 272" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  b += splatter(30, 274, 16, 8, 31) + splatter(452, 272, 16, 8, 37);
  // Contrebasse (devant le musicien, en sépia foncé).
  const bass = `
    <g transform="translate(34 -4) rotate(8)">
      <path fill="${SEPIA_DARK}" d="M0 -132C-16 -132 -24 -118 -20 -104C-17 -94 -24 -88 -30 -80C-42 -64 -40 -30 -22 -14C-10 -4 10 -4 22 -14C40 -30 42 -64 30 -80C24 -88 17 -94 20 -104C24 -118 16 -132 0 -132Z"/>
      <path d="M-7 -70c-4 6 4 14 0 20M7 -70c4 6 -4 14 0 20" stroke="${INK}" stroke-width="2" fill="none"/>
      <rect x="-3.5" y="-232" width="7" height="104" fill="${INK}"/>
      <circle cx="0" cy="-238" r="7" fill="${INK}"/>
      <path d="M0 -4V8" stroke="${INK}" stroke-width="3"/>
    </g>`;
  const bassArms = `<g stroke="${INK}" stroke-width="10" stroke-linecap="round" fill="none"><path d="M-14 -146Q-4 -176 22 -192"/><path d="M18 -142Q36 -120 40 -88"/></g>`;
  b += musician(92, 266, { instrument: '', front: bass + bassArms, lean: -2 });
  // Saxophone : le musicien se penche en arrière.
  const sax = `
    <path d="M14 -168Q30 -168 34 -156L36 -104Q36 -78 54 -80Q68 -82 66 -104" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path fill="${INK}" d="M58 -104L76 -126L80 -118L72 -100Z"/>
    <path d="M36 -140h5M36 -128h5M36 -116h5" stroke="${SEPIA}" stroke-width="2.4" stroke-linecap="round"/>`;
  const saxArms = `<g stroke="${INK}" stroke-width="10" stroke-linecap="round" fill="none"><path d="M10 -146Q28 -144 36 -134"/><path d="M14 -118Q28 -108 38 -112"/></g>`;
  b += musician(238, 266, { lean: -9, front: sax + saxArms });
  // Trompette levée.
  const trumpet = `
    <path d="M14 -168L64 -188" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    <path fill="${INK}" d="M60 -190L86 -212L94 -178Z"/>
    <path d="M34 -180l2 -8M42 -183l2 -8M50 -186l2 -8" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  const trumpetArms = `<g stroke="${INK}" stroke-width="10" stroke-linecap="round" fill="none"><path d="M12 -146Q30 -156 40 -180"/><path d="M-14 -144Q8 -150 26 -174"/></g>`;
  b += musician(388, 266, { lean: 3, front: trumpet + trumpetArms });
  // Les notes montent entre les musiciens.
  b += note(160, 120, { type: 'eighth', color: SEPIA_DARK, size: 0.9, tilt: 10 });
  b += note(186, 74, { type: 'quarter', color: INK, size: 0.75, tilt: -8 });
  b += note(320, 92, { type: 'pair', color: INK, size: 0.85, tilt: 6 });
  b += note(470, 52, { type: 'eighth', color: SEPIA, size: 0.8, tilt: -12 });
  b += note(440, 42, { type: 'quarter', color: INK, size: 0.65, tilt: 8 });
  svg('jazz-trio.svg', 490, 285, b);
}

/* ---------- 5. Cœur et guitare ---------- */
{
  const heart = 'M170 272C60 204 20 144 40 92C60 42 130 42 170 98C210 42 280 42 300 92C320 144 280 204 170 272Z';
  let b = `<path d="${heart}" fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
  <path d="${heart}" transform="translate(7 -5) rotate(2 170 160)" fill="none" stroke="${SEPIA}" stroke-width="2.4" stroke-linejoin="round"/>`;
  // Guitare en diagonale, son manche sort du cœur.
  b += `<g transform="translate(160 176) rotate(38)">
    <path fill="${INK}" d="M0 -58C-20 -58 -28 -44 -26 -30C-24 -20 -30 -14 -36 -6C-50 12 -44 46 -22 56C-10 62 10 62 22 56C44 46 50 12 36 -6C30 -14 24 -20 26 -30C28 -44 20 -58 0 -58Z"/>
    <circle cx="0" cy="-6" r="11" fill="${PAPER}"/>
    <rect x="-12" y="26" width="24" height="5" rx="2" fill="${PAPER}"/>
    <rect x="-5.5" y="-170" width="11" height="116" fill="${INK}"/>
    <path fill="${INK}" d="M-8 -172L-10 -200Q0 -206 10 -200L8 -172Z"/>
    <path d="M-2.5 -168V28M2.5 -168V28" stroke="${PAPER}" stroke-width="0.9"/>
    <path d="M-12 -194h-4M-12 -184h-4M12 -194h4M12 -184h4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
  </g>`;
  b += note(84, 46, { type: 'eighth', color: INK, size: 0.9, tilt: -10 });
  b += note(122, 48, { type: 'quarter', color: SEPIA_DARK, size: 0.7, tilt: 8 });
  b += note(250, 210, { type: 'pair', color: INK, size: 0.8, tilt: -6 });
  b += `<path fill="${SEPIA}" d="M70 196c-4-6-13-4-12 3c1 5 7 8 12 12c5-4 11-7 12-12c1-7-8-9-12-3z"/>`;
  b += splatter(300, 250, 22, 11, 17) + splatter(50, 60, 14, 7, 23, SEPIA);
  svg('coeur-guitare.svg', 340, 290, b);
}

console.log('ok');
