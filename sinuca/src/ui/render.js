/**
 * Desenho da mesa, mira e taco, em coordenadas da mesa (0..W × 0..H).
 * Só lê o TEMA, as skins e o estado; não altera nada.
 *
 * A parte estática da mesa (madeira, feltro, caçapas, marcações) é desenhada
 * uma vez num canvas de fundo e reaproveitada a cada quadro; só o que muda
 * (bolas, mira, taco, zonas) é desenhado ao vivo.
 */

import { W, H, R, RAIL, CACAPAS, TABELAS } from '../engine/config.js';
import { LINHA_CABECEIRA, PE, BAULK, RAIO_D } from '../engine/rules/comum.js';
import { MARCAS } from '../engine/rules/sinuca.js';
import { criaRng, aleatorio } from '../engine/rng.js';
import { TEMA } from './theme.js';
import { acha } from './skins.js';
import { rgb } from './ballfx.js';

const TAU = Math.PI * 2;
const PAD = 12;
const FONTE_TITULO = "'Lilita One', 'Outfit', system-ui, sans-serif";

function disco(/** @type {CanvasRenderingContext2D} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
/** @param {string} hex @param {number} f */
function tom(hex, f) {
  const [r, g, b] = rgb(hex);
  return `rgb(${Math.min(255, r * f) | 0},${Math.min(255, g * f) | 0},${Math.min(255, b * f) | 0})`;
}

// ---------- fundo da mesa (cacheado) ----------
/** @type {Map<string, HTMLCanvasElement>} */ const FUNDOS = new Map();
/** @type {HTMLCanvasElement|null} */ let RUIDO = null;

function ruido() {
  if (RUIDO) return RUIDO;
  const cv = document.createElement('canvas'); cv.width = cv.height = 160;
  const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  const img = c.createImageData(160, 160), rng = criaRng(99);
  for (let i = 0; i < 160 * 160; i++) {
    const v = aleatorio(rng), claro = aleatorio(rng) > 0.5;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = claro ? 255 : 0;
    img.data[i * 4 + 3] = v * v * 34;
  }
  c.putImageData(img, 0, 0);
  return (RUIDO = cv);
}

/** Veios da madeira: linhas finas na direção do comprimento da tábua. */
function veios(/** @type {CanvasRenderingContext2D} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {boolean} */ horizontal, /** @type {number} */ semente) {
  const rng = criaRng(semente);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const n = Math.round((horizontal ? h : w) / 2.2);
  for (let i = 0; i < n; i++) {
    const claro = aleatorio(rng) > 0.55, a = 0.04 + aleatorio(rng) * 0.1, off = (i / n) * (horizontal ? h : w), fase = aleatorio(rng) * 6, amp = 1 + aleatorio(rng) * 2.2;
    c.strokeStyle = claro ? `rgba(255,222,170,${a})` : `rgba(0,0,0,${a * 1.5})`; c.lineWidth = 0.6 + aleatorio(rng) * 1.3;
    c.beginPath();
    const passos = 14;
    for (let k = 0; k <= passos; k++) {
      const t = k / passos, o = Math.sin(t * 5 + fase) * amp;
      if (horizontal) { const px = x + t * w, py = y + off + o; k ? c.lineTo(px, py) : c.moveTo(px, py); }
      else { const px = x + off + o, py = y + t * h; k ? c.lineTo(px, py) : c.moveTo(px, py); }
    }
    c.stroke();
  }
  c.restore();
}

/** @param {string} regra @param {string} pano @param {ReturnType<typeof acha>} mesa @param {number} k */
function criaFundo(regra, pano, mesa, k) {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((W + 2 * RAIL + 2 * PAD) * k); cv.height = Math.ceil((H + 2 * RAIL + 2 * PAD) * k);
  const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  c.scale(k, k); c.translate(RAIL + PAD, RAIL + PAD);

  // madeira
  const md = c.createLinearGradient(0, -RAIL, 0, H + RAIL);
  md.addColorStop(0, mesa.madeira[0]); md.addColorStop(0.5, mesa.madeira[1]); md.addColorStop(1, mesa.madeira[2]);
  c.fillStyle = md; c.beginPath(); c.roundRect(-RAIL, -RAIL, W + 2 * RAIL, H + 2 * RAIL, 34); c.fill();
  veios(c, -RAIL, -RAIL, W + 2 * RAIL, RAIL, true, 3); veios(c, -RAIL, H, W + 2 * RAIL, RAIL, true, 4);
  veios(c, -RAIL, 0, RAIL, H, false, 5); veios(c, W, 0, RAIL, H, false, 6);
  // quinas arredondadas da madeira: bisel de luz em cima, sombra embaixo
  c.lineWidth = 2; c.strokeStyle = 'rgba(255,235,200,.30)'; c.beginPath(); c.roundRect(-RAIL + 1, -RAIL + 1, W + 2 * RAIL - 2, H + 2 * RAIL - 2, 33); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 3; c.beginPath(); c.roundRect(-RAIL - 0.5, -RAIL - 0.5, W + 2 * RAIL + 1, H + 2 * RAIL + 1, 34); c.stroke();
  // filete interno claro
  c.strokeStyle = 'rgba(255,235,200,.16)'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(-14, -14, W + 28, H + 28, 12); c.stroke();

  // feltro
  c.save(); c.beginPath(); c.roundRect(-12, -12, W + 24, H + 24, 6); c.clip();
  const pg = c.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, W * 0.62);
  pg.addColorStop(0, tom(pano, 1.22)); pg.addColorStop(0.55, pano); pg.addColorStop(1, tom(pano, 0.52));
  c.fillStyle = pg; c.fillRect(-14, -14, W + 28, H + 28);
  const pat = c.createPattern(ruido(), 'repeat');
  if (pat) { pat.setTransform(new DOMMatrix().scale(1 / k)); c.fillStyle = pat; c.fillRect(-14, -14, W + 28, H + 28); }
  const lamp = c.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, W * 0.5);
  lamp.addColorStop(0, 'rgba(255,255,255,.12)'); lamp.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = lamp; c.fillRect(-14, -14, W + 28, H + 28);
  c.restore();

  // tabelas (borracha) com sombra sobre o feltro
  const borracha = tom(pano, TEMA.borracha);
  for (const s of TABELAS) {
    c.save();
    c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 9 * k; c.shadowOffsetX = 0; c.shadowOffsetY = 0;
    c.fillStyle = borracha; c.beginPath();
    const h = s[1] === s[3];
    if (h) { const f = s[1] === 0 ? -1 : 1; c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.lineTo(s[2] + 8, s[3] + 14 * f); c.lineTo(s[0] - 8, s[1] + 14 * f); }
    else { const f = s[0] === 0 ? -1 : 1; c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.lineTo(s[2] + 14 * f, s[3] + 8); c.lineTo(s[0] + 14 * f, s[1] - 8); }
    c.closePath(); c.fill(); c.restore();
    // brilho no fio da tabela
    c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.stroke();
  }

  // caçapas: capa de metal só sobre a madeira + boca funda
  c.save();
  c.beginPath(); c.rect(-RAIL - 2, -RAIL - 2, W + 2 * RAIL + 4, H + 2 * RAIL + 4); c.rect(-12, -12, W + 24, H + 24); c.clip('evenodd');
  for (const p of CACAPAS) {
    const canto = p.x < 0 || p.x > W, rc = p.r + (canto ? 17 : 13);
    const g = c.createLinearGradient(p.x - rc, p.y - rc, p.x + rc, p.y + rc);
    g.addColorStop(0, tom(mesa.ferragem, 1.35)); g.addColorStop(0.45, tom(mesa.ferragem, 0.85)); g.addColorStop(1, tom(mesa.ferragem, 0.5));
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 6 * k; c.fillStyle = g; disco(c, p.x, p.y, rc); c.restore();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.2; c.beginPath(); c.arc(p.x, p.y, rc - 1.2, Math.PI * 1.05, Math.PI * 1.7); c.stroke();
  }
  c.restore();
  for (const p of CACAPAS) {
    const rb = p.r + 2;
    const fundo = c.createRadialGradient(p.x, p.y - rb * 0.25, 1, p.x, p.y, rb);
    fundo.addColorStop(0, '#000'); fundo.addColorStop(0.75, '#030303'); fundo.addColorStop(1, '#2a2420');
    c.fillStyle = fundo; disco(c, p.x, p.y, rb);
    c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 2.5; c.beginPath(); c.arc(p.x, p.y, rb + 0.6, 0, TAU); c.stroke();
  }

  // mira: losangos de madrepérola
  /** @param {number} x @param {number} y */
  const losango = (x, y) => {
    c.fillStyle = mesa.diamante; c.beginPath(); c.moveTo(x, y - 5.5); c.lineTo(x + 3.8, y); c.lineTo(x, y + 5.5); c.lineTo(x - 3.8, y); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 0.8; c.stroke();
  };
  for (let i = 1; i < 8; i++) { if (i === 4) continue; losango(W * i / 8, -RAIL / 2); losango(W * i / 8, H + RAIL / 2); }
  for (let i = 1; i < 4; i++) { losango(-RAIL / 2, H * i / 4); losango(W + RAIL / 2, H * i / 4); }

  // marcações do pano
  c.strokeStyle = TEMA.linhas; c.lineWidth = 1.5; c.fillStyle = TEMA.linhas;
  if (regra === 'sinuca') {
    c.beginPath(); c.moveTo(BAULK, 0); c.lineTo(BAULK, H); c.stroke();
    c.beginPath(); c.arc(BAULK, H / 2, RAIO_D, Math.PI / 2, Math.PI * 1.5); c.stroke();
    for (const p of Object.values(MARCAS)) disco(c, p.x, p.y, 2.2);
  } else if (regra !== 'luck') {
    c.beginPath(); c.moveTo(LINHA_CABECEIRA, 0); c.lineTo(LINHA_CABECEIRA, H); c.stroke();
    disco(c, PE.x, PE.y, 3);
  }
  return cv;
}

/** @param {string} regra @param {string} pano @param {ReturnType<typeof acha>} mesa @param {number} escala */
function fundo(regra, pano, mesa, escala) {
  const k = Math.min(2.4, Math.max(0.2, Math.round(escala * 8) / 8));
  const chave = `${regra}|${mesa.id}|${pano}|${k}`;
  let f = FUNDOS.get(chave);
  if (!f) {
    f = criaFundo(regra, pano, mesa, k);
    FUNDOS.set(chave, f);
    if (FUNDOS.size > 14) FUNDOS.delete(/** @type {string} */ (FUNDOS.keys().next().value));
  }
  return f;
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {{ regra:string, pano:string, bolas:import('../engine/physics.js').Bola[], rot:number, escala:number,
 *   fx:ReturnType<typeof import('./ballfx.js').criaBolasFx>, skinBolas:string, skinMesa:string,
 *   mults?:number[], cacapaQuente?:number, cantada?:number|null, zona?:string|null, visada?:number|null }} o
 */
export function desenhaMesa(c, o) {
  const mesa = acha('mesas', o.skinMesa);
  const f = fundo(o.regra, mesa.pano ?? o.pano, mesa, o.escala);
  c.imageSmoothingQuality = 'high';
  c.drawImage(f, -RAIL - PAD, -RAIL - PAD, W + 2 * RAIL + 2 * PAD, H + 2 * RAIL + 2 * PAD);
  if (o.zona === 'D') { c.fillStyle = 'rgba(255,255,255,.09)'; c.beginPath(); c.moveTo(BAULK, H / 2 - RAIO_D); c.arc(BAULK, H / 2, RAIO_D, -Math.PI / 2, Math.PI / 2, true); c.closePath(); c.fill(); }
  if (o.zona === 'cabeceira') { c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(0, 0, LINHA_CABECEIRA, H); }
  if (o.mults) o.mults.forEach((m, k) => ficha(c, o, m, k));
  if (o.cantada != null) {
    const p = CACAPAS[o.cantada];
    c.strokeStyle = TEMA.cantada; c.lineWidth = 3; c.setLineDash([6, 5]); c.lineDashOffset = -performance.now() / 60;
    c.beginPath(); c.arc(p.x, p.y, p.r + 14, 0, TAU); c.stroke(); c.setLineDash([]);
  }
  o.fx.desenha(c, o.bolas, { regra: o.regra, skin: o.skinBolas, escala: o.escala, rot: o.rot, visada: o.visada });
}

/** Ficha de cassino com o multiplicador do Luck Shot, ao lado da caçapa. */
function ficha(/** @type {CanvasRenderingContext2D} */ c, /** @type {any} */ o, /** @type {number} */ m, /** @type {number} */ k) {
  const p = CACAPAS[k], ix = p.x < W / 2 - 1 ? 1 : p.x > W / 2 + 1 ? -1 : 0, iy = p.y < H / 2 ? 1 : -1;
  const quente = o.cacapaQuente === k, cor = m >= 10 ? '#ef476f' : m >= 5 ? '#b983ff' : m >= 3 ? '#4cc9f0' : '#2dd4a0';
  c.save(); c.translate(p.x + ix * 56, p.y + iy * (ix ? 56 : 66)); c.rotate(-o.rot); c.scale(1.3, 1.3);
  if (quente) { c.shadowColor = '#ffd447'; c.shadowBlur = 24; }
  c.fillStyle = '#0b1020'; disco(c, 0, 0, 22);
  c.shadowBlur = 0;
  c.fillStyle = quente ? '#ffd447' : cor; disco(c, 0, 0, 20.5);
  c.strokeStyle = '#fff'; c.lineWidth = 3.2; c.setLineDash([5.5, 5.5]); c.beginPath(); c.arc(0, 0, 18.2, 0, TAU); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#0b1020'; disco(c, 0, 0, 14);
  c.strokeStyle = quente ? '#ffd447' : cor; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 14, 0, TAU); c.stroke();
  c.fillStyle = quente ? '#ffd447' : '#fff'; c.font = `${m >= 10 ? 14 : 15}px ${FONTE_TITULO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('x' + String(m).replace('.', ','), 0, 1.5); c.restore();
}

/**
 * Linha-guia: até o primeiro contato, bola fantasma, direção da bola-objeto e da branca.
 * @param {CanvasRenderingContext2D} c
 * @param {{x:number,y:number}} branca @param {number} ang @param {{t:number, bola:import('../engine/physics.js').Bola|null}} raio
 * @param {boolean} legal @param {number} alcance multiplicador do taco
 */
export function desenhaGuia(c, branca, ang, raio, legal, alcance) {
  const dx = Math.cos(ang), dy = Math.sin(ang), ex = branca.x + dx * raio.t, ey = branca.y + dy * raio.t;
  const x0 = branca.x + dx * (R + 3), y0 = branca.y + dy * (R + 3);
  c.save(); c.lineCap = 'round';
  // linha principal: brilho largo + fio pontilhado que "corre"
  c.strokeStyle = 'rgba(255,255,255,.10)'; c.lineWidth = 7; c.beginPath(); c.moveTo(x0, y0); c.lineTo(ex, ey); c.stroke();
  c.strokeStyle = TEMA.guia.ok; c.lineWidth = 2; c.setLineDash([9, 7]); c.lineDashOffset = -performance.now() / 45;
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]);
  if (!raio.bola) { c.fillStyle = 'rgba(255,255,255,.75)'; disco(c, ex, ey, 3); c.restore(); return; }
  // bola fantasma
  c.fillStyle = legal ? 'rgba(255,255,255,.12)' : 'rgba(255,91,75,.18)'; disco(c, ex, ey, R);
  c.strokeStyle = legal ? TEMA.guia.ok : TEMA.guia.erro; c.lineWidth = 2; c.beginPath(); c.arc(ex, ey, R, 0, TAU); c.stroke();
  if (!legal) { c.beginPath(); c.moveTo(ex - 6, ey - 6); c.lineTo(ex + 6, ey + 6); c.moveTo(ex + 6, ey - 6); c.lineTo(ex - 6, ey + 6); c.stroke(); c.restore(); return; }
  let nx = raio.bola.x - ex, ny = raio.bola.y - ey; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
  // para onde vai a bola-objeto (some aos poucos)
  const bx = raio.bola.x + nx * R, by = raio.bola.y + ny * R, len = 96 * alcance;
  const g = c.createLinearGradient(bx, by, bx + nx * len, by + ny * len);
  g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.strokeStyle = g; c.lineWidth = 2.4; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + nx * len, by + ny * len); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.4; c.beginPath(); c.arc(raio.bola.x, raio.bola.y, R + 3, 0, TAU); c.stroke();
  // para onde vai a branca (tangente)
  const d = dx * nx + dy * ny, tx = dx - d * nx, ty = dy - d * ny, lt = 64 * alcance, tg = c.createLinearGradient(ex, ey, ex + tx * lt, ey + ty * lt);
  tg.addColorStop(0, 'rgba(255,255,255,.55)'); tg.addColorStop(1, 'rgba(255,255,255,0)');
  c.strokeStyle = tg; c.lineWidth = 1.6; c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex + tx * lt, ey + ty * lt); c.stroke();
  c.restore();
}

/**
 * Taco afilado, com anéis e acabamento da skin.
 * @param {CanvasRenderingContext2D} c @param {{x:number,y:number}} b @param {number} ang @param {number} puxada 0..1 (negativo = encostando)
 * @param {string} [skinId]
 */
export function desenhaTaco(c, b, ang, puxada, skinId = 'madeira') {
  const look = acha('tacos', skinId).look;
  const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
  const recuo = R + 4 + puxada * 92, L = 440, rp = 2.7, rb = 6.4;
  const x0 = b.x - dx * recuo, y0 = b.y - dy * recuo, x1 = x0 - dx * L, y1 = y0 - dy * L;
  const poligono = (/** @type {number} */ ox, /** @type {number} */ oy) => {
    c.beginPath(); c.moveTo(x0 + ox + px * rp, y0 + oy + py * rp); c.lineTo(x1 + ox + px * rb, y1 + oy + py * rb);
    c.lineTo(x1 + ox - px * rb, y1 + oy - py * rb); c.lineTo(x0 + ox - px * rp, y0 + oy - py * rp); c.closePath();
  };
  c.save();
  // sombra no pano
  c.fillStyle = 'rgba(0,0,0,.26)'; poligono(5, 8); c.fill();
  // corpo
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, look.ponta); g.addColorStop(0.012, look.ponta); g.addColorStop(0.013, '#f2ead6'); g.addColorStop(0.03, '#f2ead6'); g.addColorStop(0.031, look.haste[0]);
  g.addColorStop(0.56, look.haste[1]); g.addColorStop(0.575, look.anel); g.addColorStop(0.595, look.cabo[0]); g.addColorStop(1, look.cabo[1]);
  c.fillStyle = g; poligono(0, 0); c.fill();
  c.save(); poligono(0, 0); c.clip();
  // luz e sombra ao longo do corpo
  const lado = (/** @type {number} */ s, /** @type {string} */ cor, /** @type {number} */ w) => {
    c.strokeStyle = cor; c.lineWidth = w; c.beginPath();
    c.moveTo(x0 + px * rp * s * 0.55, y0 + py * rp * s * 0.55); c.lineTo(x1 + px * rb * s * 0.55, y1 + py * rb * s * 0.55); c.stroke();
  };
  lado(-1, 'rgba(255,255,255,.34)', 1.3); lado(1, 'rgba(0,0,0,.38)', 2.4);
  /** anel numa posição t (0 = ponta, 1 = base) @param {number} t @param {number} esp @param {string} cor */
  const anel = (t, esp, cor) => {
    const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t, w = rp + (rb - rp) * t + 1;
    c.strokeStyle = cor; c.lineWidth = esp; c.beginPath(); c.moveTo(cx + px * w, cy + py * w); c.lineTo(cx - px * w, cy - py * w); c.stroke();
  };
  anel(0.6, 1.4, look.anel); anel(0.64, 1, look.anel); anel(0.955, 2.4, look.anel); anel(0.985, 1, 'rgba(0,0,0,.5)');
  if (look.trama) for (let t = 0.66; t < 0.94; t += 0.012) anel(t, 1.2, (Math.round(t * 100) % 2) ? 'rgba(0,0,0,.3)' : 'rgba(255,255,255,.12)');
  if (look.brilho) for (const t of [0.72, 0.8, 0.88]) { const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t; c.fillStyle = look.anel; c.beginPath(); c.moveTo(cx + dx * 5, cy + dy * 5); c.lineTo(cx + px * 3, cy + py * 3); c.lineTo(cx - dx * 5, cy - dy * 5); c.lineTo(cx - px * 3, cy - py * 3); c.closePath(); c.fill(); }
  c.restore();
  if (look.neon) {
    c.shadowColor = look.neon; c.shadowBlur = 14; c.strokeStyle = look.neon; c.lineWidth = 1.8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0 - dx * 40, y0 - dy * 40); c.lineTo(x1 + dx * 10, y1 + dy * 10); c.stroke();
  }
  c.restore();
}
