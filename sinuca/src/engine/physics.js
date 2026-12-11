/**
 * Física da mesa. Função pura do estado: sem DOM, sem relógio, sem Math.random.
 *
 * Cada bola guarda:
 *   x, y        posição
 *   vx, vy      velocidade do centro
 *   rx, ry      "velocidade de rolamento": velocidade da superfície devida ao
 *               giro em torno dos eixos horizontais. Rolando sem escorregar,
 *               (rx,ry) = (vx,vy). Efeito alto deixa maior; efeito baixo,
 *               negativo (a bola volta depois do choque).
 *   sz          efeito lateral (giro em torno do eixo vertical), em u/s na
 *               superfície. Positivo = efeito à direita de quem taca.
 *
 * Enquanto a bola escorrega, o atrito do pano tira velocidade do centro e põe
 * no giro (esfera maciça: o giro ganha 5/2 do que o centro perde) até as duas
 * coincidirem. É isso que produz siga, puxe e "bola parada" sem nenhum caso
 * especial: no choque frontal a branca entrega a velocidade, mas o giro fica.
 */

import { W, H, R, CACAPAS, TABELAS, FISICA } from './config.js';

const F = FISICA;

/**
 * @typedef {{ n:number, x:number, y:number, vx:number, vy:number, rx:number, ry:number, sz:number, fora:boolean, cacapa:number }} Bola
 * @typedef {{ primeira:number|null, tabelasDepois:number, tabelasBranca:number, caidas:{n:number,cacapa:number}[], tocadas:number[] }} Eventos
 * @typedef {{ bolas:Bola[], ev:Eventos, passos:number, aoSom?:((tipo:string, forca:number)=>void)|null }} Mundo
 */

/** @param {number} n @param {number} x @param {number} y @returns {Bola} */
export function novaBola(n, x, y) {
  return { n, x, y, vx: 0, vy: 0, rx: 0, ry: 0, sz: 0, fora: false, cacapa: -1 };
}

/** @returns {Eventos} */
export function eventosVazios() {
  return { primeira: null, tabelasDepois: 0, tabelasBranca: 0, caidas: [], tocadas: [] };
}

/** @param {Bola[]} bolas @returns {Mundo} */
export function criaMundo(bolas) {
  return { bolas, ev: eventosVazios(), passos: 0, aoSom: null };
}

const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, v));

/**
 * Dá a tacada na branca (bola n = 0).
 * @param {Mundo} m
 * @param {{ang:number, forca:number, efeitoX?:number, efeitoY?:number}} t  forca 0..1; efeito -1..1 (X: direita +, Y: alto +)
 * @param {{forca:number, efeito:number}} taco
 */
export function tacar(m, t, taco) {
  const b = m.bolas.find((o) => o.n === 0);
  if (!b || b.fora) throw new Error('branca fora da mesa');
  m.ev = eventosVazios();
  m.passos = 0;
  const v = Math.max(30, clamp(t.forca, 0, 1) * F.MAXV * taco.forca);
  const dx = Math.cos(t.ang), dy = Math.sin(t.ang);
  // ponto de contato limitado a um círculo de raio 1 (meia bola de deslocamento)
  let ex = clamp(t.efeitoX ?? 0, -1, 1), ey = clamp(t.efeitoY ?? 0, -1, 1);
  const len = Math.hypot(ex, ey);
  if (len > 1) { ex /= len; ey /= len; }
  ex *= taco.efeito; ey *= taco.efeito;
  b.vx = dx * v; b.vy = dy * v;
  // taco acertando a h·R acima do centro: giro de superfície = (5/2)·v·h; h máx = 0,5
  b.rx = dx * v * F.GIRO_LATERAL * ey;
  b.ry = dy * v * F.GIRO_LATERAL * ey;
  b.sz = v * F.GIRO_LATERAL * ex;
  m.aoSom?.('taco', clamp(t.forca, 0, 1));
}

/** Algo ainda se mexe? @param {Mundo} m */
export function emMovimento(m) {
  for (const b of m.bolas) {
    if (b.fora) continue;
    if (b.vx !== 0 || b.vy !== 0 || b.rx !== 0 || b.ry !== 0) return true;
  }
  return false;
}

/** Um passo fixo de física. @param {Mundo} m */
export function passo(m) {
  const dt = F.DT, B = m.bolas, ev = m.ev;
  m.passos++;

  // 1. atrito do pano e deslocamento
  for (const b of B) {
    if (b.fora) continue;
    if (b.vx === 0 && b.vy === 0 && b.rx === 0 && b.ry === 0) { b.sz = 0; continue; }
    const ux = b.vx - b.rx, uy = b.vy - b.ry, u = Math.hypot(ux, uy);
    if (u > 1) {
      // escorregando: o centro perde, o giro ganha 5/2, até coincidirem
      const a = F.DESLIZE * dt, nx = ux / u, ny = uy / u;
      const vx = b.vx - nx * a, vy = b.vy - ny * a, rx = b.rx + nx * a * 2.5, ry = b.ry + ny * a * 2.5;
      if ((vx - rx) * ux + (vy - ry) * uy <= 0) {
        // passou do ponto: rola sem escorregar (2,5·v + r se conserva)
        b.vx = b.rx = (2.5 * b.vx + b.rx) / 3.5;
        b.vy = b.ry = (2.5 * b.vy + b.ry) / 3.5;
      } else { b.vx = vx; b.vy = vy; b.rx = rx; b.ry = ry; }
      // arrasto do ar/pano também no deslize
      const k = 1 - F.ARRASTO * dt * 0.5;
      b.vx *= k; b.vy *= k;
    } else {
      const s = Math.hypot(b.vx, b.vy);
      const ns = Math.max(0, s - (F.ROLAMENTO + F.ARRASTO * s) * dt);
      if (s > 0) { b.vx *= ns / s; b.vy *= ns / s; }
      b.rx = b.vx; b.ry = b.vy;
    }
    if (Math.hypot(b.vx, b.vy) < F.PARADA && Math.hypot(b.vx - b.rx, b.vy - b.ry) < F.PARADA) {
      b.vx = b.vy = b.rx = b.ry = b.sz = 0;
      continue;
    }
    b.sz *= 1 - F.DECAI_LATERAL * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
  }

  // 2. choques entre bolas (sem atrito bola×bola: o giro de cada uma se mantém)
  for (let i = 0; i < B.length; i++) {
    const a = B[i];
    if (a.fora) continue;
    for (let j = i + 1; j < B.length; j++) {
      const b = B[j];
      if (b.fora) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= 4 * R * R || d2 === 0) continue;
      const d = Math.sqrt(d2);
      dx /= d; dy /= d;
      const ov = (2 * R - d) / 2;
      a.x -= dx * ov; a.y -= dy * ov; b.x += dx * ov; b.y += dy * ov;
      const rv = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy;
      if (rv >= 0) continue;
      const j2 = -(1 + F.E_BOLA) * rv / 2;
      a.vx -= j2 * dx; a.vy -= j2 * dy; b.vx += j2 * dx; b.vy += j2 * dy;
      if (ev.primeira === null) {
        if (a.n === 0) ev.primeira = b.n; else if (b.n === 0) ev.primeira = a.n;
      }
      if (!ev.tocadas.includes(a.n)) ev.tocadas.push(a.n);
      if (!ev.tocadas.includes(b.n)) ev.tocadas.push(b.n);
      m.aoSom?.('bola', -rv / 3000);
    }
  }

  // 3. tabelas e caçapas
  for (const b of B) {
    if (b.fora) continue;
    for (const s of TABELAS) {
      const ex = s[2] - s[0], ey = s[3] - s[1];
      const t = clamp(((b.x - s[0]) * ex + (b.y - s[1]) * ey) / (ex * ex + ey * ey), 0, 1);
      const px = s[0] + ex * t, py = s[1] + ey * t;
      let nx = b.x - px, ny = b.y - py;
      const d2 = nx * nx + ny * ny;
      if (d2 >= R * R || d2 === 0) continue;
      const d = Math.sqrt(d2);
      nx /= d; ny /= d;
      b.x = px + nx * R; b.y = py + ny * R;
      const vn = b.vx * nx + b.vy * ny;
      if (vn >= 0) continue;
      // normal: quica com perda
      b.vx -= (1 + F.E_TABELA) * vn * nx; b.vy -= (1 + F.E_TABELA) * vn * ny;
      // tangencial: a tabela "agarra" o ponto de contato, que gira com o efeito lateral
      const tx = -ny, ty = nx;
      const ut = b.vx * tx + b.vy * ty + b.sz;
      b.vx -= tx * ut * F.ATRITO_TABELA; b.vy -= ty * ut * F.ATRITO_TABELA;
      b.sz *= 0.55;
      // o giro de rolamento na direção da tabela se inverte em parte
      const rn = b.rx * nx + b.ry * ny;
      b.rx -= 1.5 * rn * nx; b.ry -= 1.5 * rn * ny;
      if (ev.primeira !== null) ev.tabelasDepois++;
      if (b.n === 0) ev.tabelasBranca++;
      m.aoSom?.('tabela', -vn / 4000);
    }
    let k = -1;
    for (let i = 0; i < CACAPAS.length; i++) {
      const p = CACAPAS[i];
      if (Math.hypot(b.x - p.x, b.y - p.y) < p.r) { k = i; break; }
    }
    if (k < 0 && (b.x < -R || b.x > W + R || b.y < -R || b.y > H + R)) {
      let melhor = Infinity;
      CACAPAS.forEach((p, i) => { const d = Math.hypot(b.x - p.x, b.y - p.y); if (d < melhor) { melhor = d; k = i; } });
    }
    if (k >= 0) {
      b.fora = true; b.cacapa = k;
      b.vx = b.vy = b.rx = b.ry = b.sz = 0;
      ev.caidas.push({ n: b.n, cacapa: k });
      m.aoSom?.('cacapa', 0.4);
    }
  }
}

export const LIMITE_PASSOS = Math.ceil(F.TEMPO_MAX / F.DT);

/** Algo se mexe e ainda há tempo de tacada? Quando o tempo acaba, para tudo onde está. @param {Mundo} m */
export function continua(m) {
  if (!emMovimento(m)) return false;
  if (m.passos < LIMITE_PASSOS) return true;
  for (const b of m.bolas) { b.vx = b.vy = b.rx = b.ry = b.sz = 0; }
  return false;
}

/** Roda até tudo parar. @param {Mundo} m */
export function simula(m) {
  while (continua(m)) passo(m);
}

/**
 * Raio a partir de (x,y): primeira bola (contato centro a centro a 2R) ou tabela.
 * @param {Bola[]} bolas @param {number} x @param {number} y @param {number} ang @param {number} ignora número da bola a ignorar
 * @returns {{ t:number, bola:Bola|null }}
 */
export function lancaRaio(bolas, x, y, ang, ignora) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let tm = Infinity; /** @type {Bola|null} */ let alvo = null;
  for (const b of bolas) {
    if (b.fora || b.n === ignora) continue;
    const fx = x - b.x, fy = y - b.y, bq = fx * dx + fy * dy, c = fx * fx + fy * fy - 4 * R * R, disc = bq * bq - c;
    if (disc < 0) continue;
    const t = -bq - Math.sqrt(disc);
    if (t > 0.01 && t < tm) { tm = t; alvo = b; }
  }
  let tw = Infinity;
  if (dx > 1e-9) tw = Math.min(tw, (W - R - x) / dx);
  if (dx < -1e-9) tw = Math.min(tw, (R - x) / dx);
  if (dy > 1e-9) tw = Math.min(tw, (H - R - y) / dy);
  if (dy < -1e-9) tw = Math.min(tw, (R - y) / dy);
  return tw < tm ? { t: Math.max(0, tw), bola: null } : { t: tm, bola: alvo };
}

/** O segmento a→b passa livre (corredor de 2R) das bolas, fora as ignoradas? */
export function caminhoLivre(/** @type {Bola[]} */ bolas, /** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by, /** @type {number[]} */ ignora) {
  const ex = bx - ax, ey = by - ay, L = ex * ex + ey * ey || 1;
  for (const b of bolas) {
    if (b.fora || ignora.includes(b.n)) continue;
    const t = clamp(((b.x - ax) * ex + (b.y - ay) * ey) / L, 0, 1);
    if (Math.hypot(b.x - ax - ex * t, b.y - ay - ey * t) < 2 * R - 0.5) return false;
  }
  return true;
}

/** Posição livre (não encosta em nenhuma bola)? */
export function posicaoLivre(/** @type {Bola[]} */ bolas, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ ignora) {
  if (x < R || x > W - R || y < R || y > H - R) return false;
  return !bolas.some((b) => !b.fora && b.n !== ignora && Math.hypot(b.x - x, b.y - y) < 2 * R);
}
