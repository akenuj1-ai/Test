/**
 * Desenho no canvas, em coordenadas da mesa (0..W × 0..H). Só lê o TEMA e o
 * estado; não altera nada.
 */

import { W, H, R, RAIL, CACAPAS, TABELAS } from '../engine/config.js';
import { LINHA_CABECEIRA, PE, BAULK, RAIO_D } from '../engine/rules/comum.js';
import { MARCAS } from '../engine/rules/sinuca.js';
import { TEMA } from './theme.js';

const TAU = Math.PI * 2;

function disco(/** @type {CanvasRenderingContext2D} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
function escurece(/** @type {string} */ hex, /** @type {number} */ f) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgb(${[(n >> 16) * f | 0, ((n >> 8) & 255) * f | 0, (n & 255) * f | 0]})`;
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {{ regra:string, pano:string, bolas:import('../engine/physics.js').Bola[], rot:number,
 *   mults?:number[], cacapaQuente?:number, cantada?:number|null, zona?:string|null, visada?:number|null }} o
 */
export function desenhaMesa(c, o) {
  const md = c.createLinearGradient(0, -RAIL, 0, H + RAIL);
  md.addColorStop(0, TEMA.madeira[0]); md.addColorStop(0.5, TEMA.madeira[1]); md.addColorStop(1, TEMA.madeira[2]);
  c.fillStyle = md; c.beginPath(); c.roundRect(-RAIL, -RAIL, W + 2 * RAIL, H + 2 * RAIL, 26); c.fill();
  c.strokeStyle = '#ffffff22'; c.lineWidth = 2; c.stroke();
  const pg = c.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
  pg.addColorStop(0, o.pano); pg.addColorStop(1, escurece(o.pano, 0.55));
  c.fillStyle = pg; c.fillRect(-10, -10, W + 20, H + 20);
  // tabelas (borracha)
  c.fillStyle = escurece(o.pano, TEMA.borracha);
  for (const s of TABELAS) {
    c.beginPath();
    if (s[1] === s[3]) { const k = s[1] === 0 ? -1 : 1; c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.lineTo(s[2] + 8, s[3] + 12 * k); c.lineTo(s[0] - 8, s[1] + 12 * k); }
    else { const k = s[0] === 0 ? -1 : 1; c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.lineTo(s[2] + 12 * k, s[3] + 8); c.lineTo(s[0] + 12 * k, s[1] - 8); }
    c.fill();
  }
  c.fillStyle = TEMA.diamante;
  for (let i = 1; i < 8; i++) { if (i === 4) continue; disco(c, W * i / 8, -RAIL / 2, 3); disco(c, W * i / 8, H + RAIL / 2, 3); }
  for (let i = 1; i < 4; i++) { disco(c, -RAIL / 2, H * i / 4, 3); disco(c, W + RAIL / 2, H * i / 4, 3); }
  for (const p of CACAPAS) { c.fillStyle = TEMA.bocal; disco(c, p.x, p.y, p.r + 3); }
  // marcações
  c.strokeStyle = TEMA.linhas; c.lineWidth = 1.5; c.fillStyle = TEMA.linhas;
  if (o.regra === 'sinuca') {
    c.beginPath(); c.moveTo(BAULK, 0); c.lineTo(BAULK, H); c.stroke();
    c.beginPath(); c.arc(BAULK, H / 2, RAIO_D, Math.PI / 2, Math.PI * 1.5); c.stroke();
    for (const p of Object.values(MARCAS)) disco(c, p.x, p.y, 2);
  } else if (o.regra !== 'luck') {
    c.beginPath(); c.moveTo(LINHA_CABECEIRA, 0); c.lineTo(LINHA_CABECEIRA, H); c.stroke();
    disco(c, PE.x, PE.y, 3);
  }
  if (o.zona === 'D') { c.fillStyle = '#ffffff14'; c.beginPath(); c.moveTo(BAULK, H / 2 - RAIO_D); c.arc(BAULK, H / 2, RAIO_D, -Math.PI / 2, Math.PI / 2, true); c.closePath(); c.fill(); }
  if (o.zona === 'cabeceira') { c.fillStyle = '#ffffff10'; c.fillRect(0, 0, LINHA_CABECEIRA, H); }
  // multiplicadores do Luck Shot
  if (o.mults) o.mults.forEach((m, k) => {
    const p = CACAPAS[k], ix = p.x < W / 2 - 1 ? 1 : p.x > W / 2 + 1 ? -1 : 0, iy = p.y < H / 2 ? 1 : -1;
    const quente = o.cacapaQuente === k;
    c.save(); c.translate(p.x + ix * 44, p.y + iy * (ix ? 44 : 52)); c.rotate(-o.rot);
    c.fillStyle = quente ? TEMA.luck.quente : TEMA.luck.ficha; disco(c, 0, 0, 19);
    c.strokeStyle = TEMA.luck.aro; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = quente ? '#2a1a00' : TEMA.luck.texto; c.font = `800 14px ${TEMA.fonte}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('x' + String(m).replace('.', ','), 0, 1); c.restore();
  });
  // caçapa cantada
  if (o.cantada != null) {
    const p = CACAPAS[o.cantada];
    c.strokeStyle = TEMA.cantada; c.lineWidth = 3; c.setLineDash([6, 5]); c.beginPath(); c.arc(p.x, p.y, p.r + 9, 0, TAU); c.stroke(); c.setLineDash([]);
  }
  for (const b of o.bolas) if (!b.fora) desenhaBola(c, b, o.regra, o.rot, o.visada === b.n);
}

/** @param {CanvasRenderingContext2D} c @param {import('../engine/physics.js').Bola} b @param {string} regra @param {number} rot @param {boolean} [destaque] */
export function desenhaBola(c, b, regra, rot, destaque) {
  const t = TEMA.bola(regra, b.n);
  c.save(); c.translate(b.x, b.y); c.rotate(-rot);
  if (destaque) { c.strokeStyle = TEMA.cantada; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, R + 4, 0, TAU); c.stroke(); }
  c.fillStyle = '#00000059'; c.beginPath(); c.ellipse(2.5, 3.5, R, R * 0.9, 0, 0, TAU); c.fill();
  c.beginPath(); c.arc(0, 0, R, 0, TAU); c.save(); c.clip();
  c.fillStyle = t.listrada ? CORBRANCA : t.cor; c.fillRect(-R, -R, 2 * R, 2 * R);
  if (t.listrada) { c.fillStyle = t.cor; c.fillRect(-R, -R * 0.56, 2 * R, R * 1.12); }
  if (t.rotulo) {
    c.fillStyle = '#f8f5ec'; disco(c, 0, 0, R * 0.5);
    c.fillStyle = '#111'; c.font = `800 ${t.rotulo.length > 1 ? 8 : 10}px ${TEMA.fonte}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(t.rotulo, 0, 0.6);
  }
  const g = c.createRadialGradient(-R * 0.4, -R * 0.45, 1, 0, 0, R * 1.05);
  g.addColorStop(0, '#ffffffb0'); g.addColorStop(0.35, '#ffffff10'); g.addColorStop(1, '#0000006e');
  c.fillStyle = g; c.fillRect(-R, -R, 2 * R, 2 * R);
  c.restore(); c.restore();
}
const CORBRANCA = '#f4f1e6';

/**
 * Linha-guia: até o primeiro contato, bola fantasma, direção da bola-objeto e da branca.
 * @param {CanvasRenderingContext2D} c
 * @param {{x:number,y:number}} branca @param {number} ang @param {{t:number, bola:import('../engine/physics.js').Bola|null}} raio
 * @param {boolean} legal @param {number} alcance multiplicador do taco
 */
export function desenhaGuia(c, branca, ang, raio, legal, alcance) {
  const dx = Math.cos(ang), dy = Math.sin(ang), ex = branca.x + dx * raio.t, ey = branca.y + dy * raio.t;
  c.strokeStyle = TEMA.guia.ok; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(branca.x + dx * R, branca.y + dy * R); c.lineTo(ex, ey); c.stroke();
  if (!raio.bola) return;
  c.strokeStyle = legal ? TEMA.guia.ok : TEMA.guia.erro;
  c.beginPath(); c.arc(ex, ey, R, 0, TAU); c.stroke();
  if (!legal) { c.beginPath(); c.moveTo(ex - 6, ey - 6); c.lineTo(ex + 6, ey + 6); c.moveTo(ex + 6, ey - 6); c.lineTo(ex - 6, ey + 6); c.stroke(); return; }
  let nx = raio.bola.x - ex, ny = raio.bola.y - ey; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
  c.beginPath(); c.moveTo(raio.bola.x, raio.bola.y); c.lineTo(raio.bola.x + nx * 80 * alcance, raio.bola.y + ny * 80 * alcance); c.stroke();
  const d = dx * nx + dy * ny, tx = dx - d * nx, ty = dy - d * ny;
  c.strokeStyle = TEMA.guia.fraca;
  c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex + tx * 60 * alcance, ey + ty * 60 * alcance); c.stroke();
}

/** @param {CanvasRenderingContext2D} c @param {{x:number,y:number}} b @param {number} ang @param {number} puxada 0..1 */
export function desenhaTaco(c, b, ang, puxada) {
  const dx = Math.cos(ang), dy = Math.sin(ang), recuo = R + 6 + puxada * 90, L = 420;
  const x0 = b.x - dx * recuo, y0 = b.y - dy * recuo, x1 = x0 - dx * L, y1 = y0 - dy * L;
  c.lineCap = 'round';
  c.strokeStyle = '#00000055'; c.lineWidth = 9; c.beginPath(); c.moveTo(x0 + 4, y0 + 6); c.lineTo(x1 + 4, y1 + 6); c.stroke();
  const g = c.createLinearGradient(x0, y0, x1, y1), t = TEMA.taco;
  g.addColorStop(0, t.ponteira); g.addColorStop(0.015, t.ferrula); g.addColorStop(0.55, t.haste); g.addColorStop(0.56, t.cabo); g.addColorStop(1, t.fim);
  c.strokeStyle = g; c.lineWidth = 7; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.lineCap = 'butt';
}
