/**
 * Peças comuns às regras: zonas de bola na mão, montagem de triângulo e
 * losango, reposição de bola na marca.
 */

import { W, H, R } from '../config.js';
import { novaBola, posicaoLivre } from '../physics.js';
import { embaralha } from '../rng.js';

export const PE = { x: W * 0.75, y: H / 2 };          // marca do pé (8 e 9 bolas)
export const LINHA_CABECEIRA = W * 0.25;

// Sinuca brasileira: linha de saída a ~20,6% do comprimento, "D" de raio ~8,2%
export const BAULK = 206;
export const RAIO_D = 82;

/** Zonas onde a branca pode ser colocada com bola na mão. */
export const ZONAS = {
  qualquer: { nome: 'qualquer lugar', dentro: (/** @type {number} */ _x, /** @type {number} */ _y) => true, padrao: { x: W * 0.25, y: H / 2 } },
  cabeceira: { nome: 'atrás da linha', dentro: (/** @type {number} */ x, /** @type {number} */ _y) => x <= LINHA_CABECEIRA, padrao: { x: W * 0.22, y: H / 2 } },
  D: { nome: 'dentro do D', dentro: (/** @type {number} */ x, /** @type {number} */ y) => x <= BAULK && Math.hypot(x - BAULK, y - H / 2) <= RAIO_D, padrao: { x: BAULK - 40, y: H / 2 + 40 } },
};

/** A branca pode ficar em (x,y) dentro da zona? */
export function colocacaoValida(/** @type {import('../physics.js').Bola[]} */ bolas, /** @type {keyof typeof ZONAS} */ zona, /** @type {number} */ x, /** @type {number} */ y) {
  return ZONAS[zona].dentro(x, y) && posicaoLivre(bolas, x, y, 0);
}

/** Procura uma posição válida perto do ponto padrão da zona. */
export function lugarNaZona(/** @type {import('../physics.js').Bola[]} */ bolas, /** @type {keyof typeof ZONAS} */ zona) {
  const p = ZONAS[zona].padrao;
  for (let r = 0; r < 300; r += 6) {
    for (let a = 0; a < 16; a++) {
      const x = p.x + Math.cos(a / 16 * Math.PI * 2) * r, y = p.y + Math.sin(a / 16 * Math.PI * 2) * r;
      if (colocacaoValida(bolas, zona, x, y)) return { x, y };
    }
  }
  return { x: p.x, y: p.y };
}

/** Triângulo de 15 (8-ball): 1 no ápice, 8 no centro, um canto de cada grupo. */
export function trianguloOito(/** @type {{s:number}} */ rng) {
  const lisas = embaralha(rng, [2, 3, 4, 5, 6, 7]);
  const listradas = embaralha(rng, [9, 10, 11, 12, 13, 14, 15]);
  /** @type {number[]} */ const vaga = Array(15);
  vaga[0] = 1; vaga[4] = 8;
  const c1 = /** @type {number} */ (lisas.pop()), c2 = /** @type {number} */ (listradas.pop());
  if (rng.s & 1) { vaga[10] = c1; vaga[14] = c2; } else { vaga[10] = c2; vaga[14] = c1; }
  const resto = embaralha(rng, [...lisas, ...listradas]);
  for (let i = 0; i < 15; i++) if (vaga[i] == null) vaga[i] = /** @type {number} */ (resto.pop());
  const bolas = [novaBola(0, W * 0.22, H / 2)];
  const g = 2 * R + 0.3;
  let i = 0;
  for (let fila = 0; fila < 5; fila++) {
    for (let k = 0; k <= fila; k++) bolas.push(novaBola(vaga[i++], PE.x + fila * g * 0.866, PE.y + (k - fila / 2) * g));
  }
  return bolas;
}

/** Losango de 9 (9-ball): 1 no ápice, 9 no centro. */
export function losangoNove(/** @type {{s:number}} */ rng) {
  const filas = [1, 2, 3, 2, 1];
  const outras = embaralha(rng, [2, 3, 4, 5, 6, 7, 8]);
  const bolas = [novaBola(0, W * 0.22, H / 2)];
  const g = 2 * R + 0.3;
  let idx = 0;
  for (let f = 0; f < 5; f++) {
    for (let k = 0; k < filas[f]; k++) {
      let n;
      if (idx === 0) n = 1; else if (idx === 4) n = 9; else n = /** @type {number} */ (outras.pop());
      bolas.push(novaBola(n, PE.x + f * g * 0.866, PE.y + (k - (filas[f] - 1) / 2) * g));
      idx++;
    }
  }
  return bolas;
}

/** Recoloca a bola n na marca do pé (ou logo atrás dela, se ocupada). */
export function recolocaNoPe(/** @type {import('../physics.js').Bola[]} */ bolas, /** @type {number} */ n) {
  const b = bolas.find((o) => o.n === n);
  if (!b) return;
  b.fora = false; b.cacapa = -1;
  b.vx = b.vy = b.rx = b.ry = b.sz = 0;
  b.x = PE.x; b.y = PE.y;
  while (!posicaoLivre(bolas, b.x, b.y, n) && b.x < W - R) b.x += 1;
}

/** Bolas na mesa (exceto a branca). */
export const naMesa = (/** @type {import('../physics.js').Bola[]} */ bolas) => bolas.filter((b) => !b.fora && b.n !== 0).map((b) => b.n);
