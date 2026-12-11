/**
 * Luck Shot: uma tacada, bola dourada (n = 16), cada caçapa com um
 * multiplicador sorteado. Encaçapou a dourada sem a branca cair: ganha
 * entrada × multiplicador daquela caçapa.
 *
 * O sorteio sai da semente do servidor e o resultado é recalculado lá a
 * partir da tacada (ângulo, força, efeito) — o celular só anima.
 */

import { W, H, R, LUCK, TACOS } from './config.js';
import { novaBola, criaMundo, tacar, simula } from './physics.js';
import { criaRng, aleatorio, embaralha } from './rng.js';

export const DOURADA = 16;

/** @param {number} seed */
export function criaLuck(seed) {
  const rng = criaRng(seed);
  const mult = embaralha(rng, [...LUCK.MULTIPLICADORES]);
  const ob = novaBola(DOURADA, W * (0.3 + aleatorio(rng) * 0.4), H * (0.25 + aleatorio(rng) * 0.5));
  let cx = 0, cy = 0, d = 0, tentativas = 0;
  do {
    cx = W * (0.08 + aleatorio(rng) * 0.84);
    cy = R * 3 + aleatorio(rng) * (H - R * 6);
    d = Math.hypot(cx - ob.x, cy - ob.y);
  } while ((d < 180 || d > 430) && ++tentativas < 1000);
  return { seed, mult, bolas: [novaBola(0, cx, cy), ob] };
}

/**
 * Resolve uma tacada. Mesma função no servidor e no celular.
 * @param {ReturnType<typeof criaLuck>} estado
 * @param {{ang:number, forca:number, efeitoX?:number, efeitoY?:number}} t
 */
export function resolveLuck(estado, t) {
  const ok = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v);
  if (!ok(t.ang) || !ok(t.forca) || t.forca < 0 || t.forca > 1) throw new Error('tacada malformada');
  if (Math.hypot(t.efeitoX ?? 0, t.efeitoY ?? 0) > 1.0001) throw new Error('efeito fora do limite');
  const mundo = criaMundo(estado.bolas.map((b) => ({ ...b })));
  tacar(mundo, t, TACOS.padrao);
  simula(mundo);
  const branca = mundo.ev.caidas.find((c) => c.n === 0);
  const dourada = mundo.ev.caidas.find((c) => c.n === DOURADA);
  const mult = !branca && dourada ? estado.mult[dourada.cacapa] : 0;
  return { mult, cacapa: dourada ? dourada.cacapa : -1, branca: !!branca, tocou: mundo.ev.primeira === DOURADA };
}
