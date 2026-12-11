/**
 * Bolas que rolam de verdade na tela.
 *
 * Cada bola guarda uma orientação 3D (quaternion). A cada quadro ela gira de
 * acordo com o rolamento que o motor já calcula (rx, ry = velocidade da
 * superfície; sz = efeito lateral), então follow, puxada e efeito aparecem
 * como a bola realmente girando. A textura (cor, listra, número, pontos da
 * branca) é procedural: para cada pixel da esfera descobrimos que ponto da
 * superfície ele mostra e pintamos de acordo com a skin.
 *
 * Só desenho. Não lê nem altera nada do motor além de ler as bolas.
 *
 * Eixos: x para a direita, y para CIMA, z para o jogador (mão direita). O motor
 * usa y para baixo, por isso aparecem sinais trocados nas conversões abaixo.
 */

import { R, CACAPAS } from '../engine/config.js';
import { acha } from './skins.js';

const TAU = Math.PI * 2;
const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => (v < a ? a : v > b ? b : v);
/** 0 em a, 1 em b, suave entre os dois (a pode ser maior que b). */
const suave = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const COS_D = 0.866, SIN_D = 0.5;   // disco do número: 30° de abertura
const BANDA = 0.56;                 // meia-altura da listra
const G = 48;                       // resolução do número
let versaoGlifos = 0;

// ---------- cores ----------
/** @param {string} hex */
export function rgb(hex) { const n = parseInt(hex.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const mistura = (/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number} */ t, /** @type {number[]} */ o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; };

// ---------- números ----------
/** @type {Map<string, Uint8Array>} */ const GLIFOS = new Map();
/** @param {string} txt */
function glifo(txt) {
  let g = GLIFOS.get(txt);
  if (g) return g;
  const cv = document.createElement('canvas'); cv.width = cv.height = G;
  const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d', { willReadFrequently: true }));
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `800 ${txt.length > 1 ? 31 : 40}px Outfit, Arial, sans-serif`;
  c.fillText(txt, G / 2, G / 2 + 2);
  const d = c.getImageData(0, 0, G, G).data;
  g = new Uint8Array(G * G);
  for (let i = 0; i < G * G; i++) g[i] = d[i * 4 + 3];
  GLIFOS.set(txt, g);
  return g;
}

// ---------- geometria da esfera (iluminação fixa na tela) ----------
/** @type {Map<string, {nx:Float32Array, ny:Float32Array, nz:Float32Array, luz:Float32Array, brilho:Float32Array, alfa:Float32Array}>} */
const GEO = new Map();
/** @param {number} S @param {number} rot 0 ou 1 (mesa girada 90° em retrato) */
function geo(S, rot) {
  const chave = `${S}/${rot}`;
  let g = GEO.get(chave);
  if (g) return g;
  const n = S * S;
  g = { nx: new Float32Array(n), ny: new Float32Array(n), nz: new Float32Array(n), luz: new Float32Array(n), brilho: new Float32Array(n), alfa: new Float32Array(n) };
  const c = S / 2, r = S / 2 - 0.5;
  const L = [-0.42, 0.55, 0.72], ll = Math.hypot(...L); L[0] /= ll; L[1] /= ll; L[2] /= ll;
  const H = [L[0], L[1], L[2] + 1], hl = Math.hypot(...H); H[0] /= hl; H[1] /= hl; H[2] /= hl;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px;
    let dx = (px + 0.5 - c) / r, dy = (py + 0.5 - c) / r;
    const d = Math.hypot(dx, dy);
    g.alfa[i] = clamp((1 - d) * r + 0.5, 0, 1);
    if (d > 1) { dx /= d; dy /= d; }
    const z = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
    // normal na tela (y para cima)
    const sx = dx, sy = -dy;
    const dif = Math.max(0, sx * L[0] + sy * L[1] + z * L[2]);
    g.luz[i] = (0.30 + 0.78 * dif) * (0.82 + 0.18 * z);
    g.brilho[i] = Math.pow(Math.max(0, sx * H[0] + sy * H[1] + z * H[2]), 46) * 0.95
      + Math.pow(Math.max(0, -sx * 0.5 + sy * -0.6 + z * 0.62), 14) * 0.06;
    // mesma normal, no referencial da mesa (desfaz a rotação do canvas)
    if (rot) { g.nx[i] = -sy; g.ny[i] = sx; } else { g.nx[i] = sx; g.ny[i] = sy; }
    g.nz[i] = z;
  }
  GEO.set(chave, g);
  return g;
}

// ---------- como cada skin pinta um ponto da superfície ----------
/**
 * @typedef {{ cor:number[], listrada:boolean, numero:string, branca:boolean, dourada:boolean, disco:number[], texto:number[], pontos:number[], cinza:number[] }} Kit
 * @typedef {(bx:number, by:number, bz:number, o:number[]) => void} Pintor
 *   o[0..2] = cor, o[3] = quanto é brilho próprio (0..1), o[4] = multiplicador do reflexo
 */
const BRANCO = [246, 243, 234], MARFIM = [239, 230, 207], GELO = [210, 232, 250], PEROLA = [251, 244, 220];

/** @param {string} regra @param {number} n @param {ReturnType<typeof acha>} skin @returns {Kit} */
function montaKit(regra, n, skin) {
  const dourada = n === 16;
  let hex, listrada = false, numero = '';
  if (n === 0) hex = skin.branca;
  else if (dourada) hex = '#e6b73f';
  else if (regra === 'sinuca') { hex = skin.sinuca[n]; numero = String(n); }
  else { hex = skin.pool[n > 8 ? n - 8 : n]; listrada = n > 8; numero = String(n); }
  const claro = skin.estilo === 'royal' || skin.estilo === 'marfim';
  return {
    cor: rgb(hex), listrada, numero: dourada ? '★' : numero, branca: n === 0, dourada,
    disco: skin.estilo === 'royal' ? [232, 186, 72] : skin.estilo === 'marfim' ? [244, 236, 214] : [248, 245, 236],
    texto: claro && skin.estilo === 'marfim' ? [58, 38, 28] : [20, 20, 24],
    pontos: rgb(skin.pontos), cinza: [120, 120, 130],
  };
}

/** @param {Kit} k @param {string} estilo @returns {Pintor} */
function criaPintor(k, estilo) {
  const gl = k.numero ? glifo(k.numero) : null;
  const tmp = [0, 0, 0], tmp2 = [0, 0, 0];
  /** número no disco de ±z. Devolve a opacidade da tinta (0..1) ou -1 fora do disco, e a posição do disco em `disco`. */
  const disco = { dentro: 0, tinta: 0 };
  /** @param {number} bx @param {number} by @param {number} bz */
  function lugarDoNumero(bx, by, bz) {
    disco.dentro = 0; disco.tinta = 0;
    if (!k.numero) return;
    const az = Math.abs(bz), t = suave(COS_D - 0.012, COS_D + 0.022, az);
    if (t <= 0) return;
    disco.dentro = t;
    const s = bz > 0 ? 1 : -1, u = (bx * s) / SIN_D, v = by / SIN_D;
    const gx = ((u * 0.5 + 0.5) * G) | 0, gy = ((-v * 0.5 + 0.5) * G) | 0;
    if (gx >= 0 && gx < G && gy >= 0 && gy < G && gl) disco.tinta = gl[gy * G + gx] / 255;
  }

  switch (estilo) {
    case 'neon': {
      const dark = [k.cor[0] * 0.12 + 6, k.cor[1] * 0.12 + 8, k.cor[2] * 0.14 + 16], neon = k.branca ? [200, 236, 255] : k.cor;
      return (bx, by, bz, o) => {
        o[3] = 0; o[4] = 1;
        if (k.branca) {
          mistura(GELO, GELO, 0, o); o[3] = 0.15;
          const m = Math.max(Math.abs(bx), Math.abs(by), Math.abs(bz)), t = suave(0.95, 0.972, m);
          if (t > 0) { mistura(o, k.pontos, t, o); o[3] = 0.9 * t + 0.15 * (1 - t); }
          return;
        }
        let glow = 0;
        mistura(dark, dark, 0, o);
        if (k.listrada) { const t = suave(BANDA, BANDA - 0.05, Math.abs(by)); if (t > 0) { mistura(o, neon, t, o); glow = 0.8 * t; } }
        else {
          // dois círculos máximos: a rotação fica visível mesmo na bola lisa
          const t = Math.max(suave(0.075, 0.035, Math.abs(by)), suave(0.07, 0.03, Math.abs(bx)) * 0.85);
          if (t > 0) { mistura(o, neon, t, o); glow = 0.9 * t; }
        }
        lugarDoNumero(bx, by, bz);
        if (disco.dentro > 0) {
          mistura(o, neon, disco.dentro, o); glow = Math.max(glow, 0.85 * disco.dentro);
          if (disco.tinta > 0) { mistura(o, [10, 12, 24], disco.tinta, o); glow *= 1 - 0.7 * disco.tinta; }
        }
        o[3] = glow;
      };
    }
    case 'royal': {
      const ouro = [232, 186, 72], noite = [24, 18, 30];
      return (bx, by, bz, o) => {
        o[3] = 0; o[4] = 1.1;
        if (k.branca) {
          mistura(PEROLA, PEROLA, 0, o);
          const m = Math.max(Math.abs(bx), Math.abs(by), Math.abs(bz)), t = suave(0.95, 0.972, m);
          if (t > 0) { mistura(o, ouro, t, o); o[4] = 1.7; }
          return;
        }
        if (k.listrada) {
          mistura(noite, noite, 0, o);
          const t = suave(BANDA, BANDA - 0.035, Math.abs(by)); if (t > 0) mistura(o, k.cor, t, o);
          const f = suave(0.03, 0.0, Math.abs(Math.abs(by) - BANDA)); if (f > 0) { mistura(o, ouro, f, o); o[4] = 1.7; }
        } else {
          mistura(k.cor, k.cor, 0, o);
          const f = suave(0.04, 0.012, Math.abs(by)); if (f > 0) { mistura(o, ouro, f, o); o[4] = 1.7; }
        }
        lugarDoNumero(bx, by, bz);
        if (disco.dentro > 0) { mistura(o, k.dourada ? [255, 236, 170] : ouro, disco.dentro, o); o[4] = 1.5; if (disco.tinta > 0) mistura(o, [26, 18, 8], disco.tinta, o); }
      };
    }
    case 'marmore': {
      return (bx, by, bz, o) => {
        o[3] = 0; o[4] = 1;
        const v = Math.sin(bx * 6.1 + Math.sin(by * 4.3 + bz * 2.7) * 1.9 + bz * 3.7);
        const w = Math.sin(by * 5.3 + Math.sin(bz * 3.9 + bx * 2.1) * 2.3 + bx * 2.9);
        const veia = suave(0.13, 0.0, Math.abs(v)) * 0.6 + suave(0.07, 0.0, Math.abs(w)) * 0.4;
        const tom = 0.93 + 0.07 * Math.sin(bx * 13 + by * 7 + bz * 9);
        let base = k.cor;
        if (k.listrada) { const t = suave(BANDA, BANDA - 0.04, Math.abs(by)); mistura(BRANCO, k.cor, t, tmp); base = tmp; }
        const claro = base[0] + base[1] + base[2] > 480;
        o[0] = base[0] * tom; o[1] = base[1] * tom; o[2] = base[2] * tom;
        if (veia > 0) mistura(o, claro ? [120, 118, 112] : [236, 232, 224], veia * (claro ? 0.5 : 0.42), o);
        if (k.branca) {
          const m = Math.max(Math.abs(bx), Math.abs(by), Math.abs(bz)), t = suave(0.95, 0.972, m);
          if (t > 0) mistura(o, k.pontos, t, o);
          return;
        }
        lugarDoNumero(bx, by, bz);
        if (disco.dentro > 0) { mistura(o, [248, 245, 236], disco.dentro, o); if (disco.tinta > 0) mistura(o, [20, 20, 24], disco.tinta, o); }
      };
    }
    default: {   // 'resina' e 'marfim'
      const marfim = estilo === 'marfim';
      return (bx, by, bz, o) => {
        o[3] = 0; o[4] = 1;
        let base = k.cor;
        if (k.listrada) { const t = suave(BANDA, BANDA - 0.04, Math.abs(by)); mistura(marfim ? MARFIM : BRANCO, k.cor, t, tmp); base = tmp; }
        o[0] = base[0]; o[1] = base[1]; o[2] = base[2];
        if (marfim) { const gr = 0.965 + 0.035 * Math.sin(bx * 47 + by * 31 + bz * 53); o[0] *= gr; o[1] *= gr; o[2] *= gr; }
        if (k.branca) {
          const m = Math.max(Math.abs(bx), Math.abs(by), Math.abs(bz)), t = suave(0.95, 0.972, m);
          if (t > 0) mistura(o, k.pontos, t, o);
          return;
        }
        lugarDoNumero(bx, by, bz);
        if (disco.dentro > 0) {
          mistura(o, k.disco, disco.dentro, o);
          if (disco.tinta > 0) { mistura(o, k.texto, disco.tinta, tmp2); o[0] = tmp2[0]; o[1] = tmp2[1]; o[2] = tmp2[2]; }
        }
      };
    }
  }
}

// ---------- quaternions ----------
/** @typedef {[number, number, number, number]} Q */
const qMul = (/** @type {Q} */ a, /** @type {Q} */ b) => /** @type {Q} */ ([
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
]);
const qEixo = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ ang) => { const l = Math.hypot(x, y, z) || 1, s = Math.sin(ang / 2) / l; return /** @type {Q} */ ([Math.cos(ang / 2), x * s, y * s, z * s]); };
const qNorm = (/** @type {Q} */ q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; return q; };
/** posição inicial: número de frente, com uma inclinação diferente para cada bola */
function qInicial(/** @type {number} */ n) {
  const h = (k) => { const x = Math.sin((n + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  let q = qEixo(0, 0, 1, h(1) * TAU);
  q = qMul(qEixo(1, 0, 0, (h(2) - 0.5) * 0.9), q);
  q = qMul(qEixo(0, 1, 0, (h(3) - 0.5) * 0.9), q);
  return qNorm(q);
}

/** limite visual de giro por quadro, em radianos (acima disso a roda "gira ao contrário") */
const GIRO_MAX = 0.9;
const DURACAO_CACAPA = 340;

/**
 * @typedef {{ q:Q, canvas:HTMLCanvasElement, c:CanvasRenderingContext2D, img:ImageData|null, S:number, chave:string, qDesenhado:Q|null,
 *   fora:boolean, anim:null|{t0:number, x0:number, y0:number, k:number}, lx:number, ly:number, kit?:Kit, pintor?:Pintor }} EstadoBola
 */

/** Um conjunto de bolas animadas (uma mesa). */
export function criaBolasFx() {
  /** @type {Map<number, EstadoBola>} */ const est = new Map();
  const sombra = criaSombra();

  /** @param {number} n */
  function estado(n) {
    let s = est.get(n);
    if (!s) {
      const canvas = document.createElement('canvas');
      s = { q: qInicial(n), canvas, c: /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')), img: null, S: 0, chave: '', qDesenhado: null, fora: false, anim: null, lx: 0, ly: 0 };
      est.set(n, s);
    }
    return s;
  }

  /** Gira as bolas conforme o rolamento do motor durante `dt` segundos de simulação. */
  function atualiza(/** @type {import('../engine/physics.js').Bola[]} */ bolas, /** @type {number} */ dt) {
    if (dt <= 0) return;
    for (const b of bolas) {
      if (b.fora) continue;
      const wx = b.ry / R, wy = b.rx / R, wz = b.sz / R, w = Math.hypot(wx, wy, wz);
      if (w < 0.02) continue;
      const s = estado(b.n);
      s.q = qNorm(qMul(qEixo(wx, wy, wz, Math.min(w * dt, GIRO_MAX)), s.q));
    }
  }

  /** @param {EstadoBola} s @param {number} S @param {number} rotQ @param {Kit} kit @param {Pintor} pinta @param {ReturnType<typeof acha>} skin */
  function pintaSprite(s, S, rotQ, kit, pinta, skin) {
    const g = geo(S, rotQ);
    if (s.canvas.width !== S) { s.canvas.width = s.canvas.height = S; s.img = null; }
    if (!s.img) s.img = s.c.createImageData(S, S);
    const d = s.img.data, [w, x, y, z] = s.q, o = [0, 0, 0, 0, 1];
    const m00 = 1 - 2 * (y * y + z * z), m01 = 2 * (x * y - w * z), m02 = 2 * (x * z + w * y);
    const m10 = 2 * (x * y + w * z), m11 = 1 - 2 * (x * x + z * z), m12 = 2 * (y * z - w * x);
    const m20 = 2 * (x * z - w * y), m21 = 2 * (y * z + w * x), m22 = 1 - 2 * (x * x + y * y);
    const gloss = skin.brilho;
    for (let i = 0, n = S * S; i < n; i++) {
      const a = g.alfa[i];
      if (a <= 0) { d[i * 4 + 3] = 0; continue; }
      const wx = g.nx[i], wy = g.ny[i], wz = g.nz[i];
      pinta(m00 * wx + m10 * wy + m20 * wz, m01 * wx + m11 * wy + m21 * wz, m02 * wx + m12 * wy + m22 * wz, o);
      const luz = g.luz[i], pr = o[3], sp = g.brilho[i] * gloss * o[4] * 255;
      const f = luz * (1 - pr) + pr * (0.7 + 0.3 * wz);
      const p = i * 4;
      d[p] = o[0] * f + sp; d[p + 1] = o[1] * f + sp; d[p + 2] = o[2] * f + sp; d[p + 3] = a * 255;
    }
    s.c.putImageData(s.img, 0, 0);
    s.qDesenhado = [w, x, y, z];
  }

  /**
   * @param {CanvasRenderingContext2D} c
   * @param {import('../engine/physics.js').Bola[]} bolas
   * @param {{ regra:string, skin:string, escala:number, rot:number, visada?:number|null, destaque?:string }} o
   *   escala = pixels da tela por unidade da mesa (para escolher a resolução)
   */
  function desenha(c, bolas, o) {
    const agora = performance.now(), skin = acha('bolas', o.skin), S = clamp(Math.round(2 * R * o.escala), 22, 92), rotQ = o.rot ? 1 : 0;
    /** @type {{b:{n:number}, s:EstadoBola, x:number, y:number, k:number, a:number}[]} */ const fila = [];
    for (const b of bolas) {
      const s = estado(b.n);
      let x = b.x, y = b.y, k = 1, a = 1;
      if (b.fora) {
        if (!s.fora) { s.fora = true; s.anim = b.cacapa >= 0 ? { t0: agora, x0: s.lx, y0: s.ly, k: b.cacapa } : null; }
        const an = s.anim;
        if (!an || agora - an.t0 > DURACAO_CACAPA) continue;
        const t = (agora - an.t0) / DURACAO_CACAPA, e = t * t, p = CACAPAS[an.k];
        x = an.x0 + (p.x - an.x0) * Math.min(1, t * 1.4); y = an.y0 + (p.y - an.y0) * Math.min(1, t * 1.4);
        k = 1 - 0.45 * e; a = 1 - 0.85 * e;
      } else { s.fora = false; s.anim = null; s.lx = b.x; s.ly = b.y; }
      fila.push({ b, s, x, y, k, a });
    }
    // sombras primeiro, para uma bola nunca ficar sombreada pela vizinha
    for (const f of fila) { c.globalAlpha = 0.9 * f.a; c.drawImage(sombra, f.x - R * 1.6 + 2.2, f.y - R * 1.6 + 3.4, R * 3.2 * f.k, R * 3.2 * f.k); }
    c.globalAlpha = 1;
    for (const f of fila) {
      const { s, b } = f, chave = `${o.regra}/${o.skin}/${b.n}/${S}/${rotQ}/${versaoGlifos}`;
      const q = s.q, qd = s.qDesenhado, mudouTipo = chave !== s.chave;
      if (mudouTipo || !qd || Math.abs(q[0] * qd[0] + q[1] * qd[1] + q[2] * qd[2] + q[3] * qd[3]) < 0.99995) {
        if (mudouTipo || !s.kit || !s.pintor) { s.kit = montaKit(o.regra, b.n, skin); s.pintor = criaPintor(s.kit, skin.estilo); s.chave = chave; }
        pintaSprite(s, S, rotQ, s.kit, s.pintor, skin);
      }
      c.save(); c.translate(f.x, f.y); c.rotate(-o.rot); c.globalAlpha = f.a;
      if (o.visada === b.n) { c.globalAlpha = 1; c.strokeStyle = '#ffd447'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, R + 4, 0, TAU); c.stroke(); c.globalAlpha = f.a; }
      c.drawImage(s.canvas, -R * f.k - 0.5, -R * f.k - 0.5, (2 * R + 1) * f.k, (2 * R + 1) * f.k);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  /** Bola parada, de frente, para ícones (HUD, loja). @returns {HTMLCanvasElement} */
  function sprite(/** @type {number} */ n, /** @type {string} */ regra, /** @type {string} */ skinId, /** @type {number} */ px) {
    const skin = acha('bolas', skinId), S = clamp(Math.round(px), 14, 160);
    const s = { q: qInicial(n), canvas: document.createElement('canvas'), c: /** @type {any} */ (null), img: null, S: 0, chave: '', qDesenhado: null, fora: false, anim: null, lx: 0, ly: 0 };
    s.canvas.width = s.canvas.height = S;
    s.c = /** @type {CanvasRenderingContext2D} */ (s.canvas.getContext('2d'));
    const kit = montaKit(regra, n, skin);
    pintaSprite(/** @type {EstadoBola} */ (s), S, 0, kit, criaPintor(kit, skin.estilo), skin);
    return s.canvas;
  }

  /** Zera as orientações (nova partida). */
  function reinicia() { est.clear(); }
  return { atualiza, desenha, sprite, reinicia };
}

function criaSombra() {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  const g = c.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  return cv;
}

/** As fontes carregam depois: refaz os números quando chegarem. */
export function recarregaGlifos() { GLIFOS.clear(); versaoGlifos++; }
