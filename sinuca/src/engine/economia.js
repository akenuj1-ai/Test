/**
 * Contas de dinheiro. Tudo em centavos inteiros: nada de 0,1 + 0,2.
 */

import { TAXA_CASA, APOSTAS } from './config.js';

/** Prêmio de cada jogador vencedor. Em 1v1 e 2v2 cada um aposta `aposta`. */
export function premioPorVencedor(/** @type {number} */ aposta) {
  return Math.floor(aposta * 2 * (1 - TAXA_CASA));
}

/** Quanto a casa fica numa mesa com `jogadores` apostando `aposta`. */
export function taxaDaMesa(/** @type {number} */ aposta, /** @type {number} */ jogadores) {
  return aposta * jogadores - premioPorVencedor(aposta) * (jogadores / 2);
}

/** A aposta existe na tabela de mesas? (o servidor não aceita valor inventado) */
export const apostaValida = (/** @type {number} */ v) => APOSTAS.includes(v);

/** Prêmio do Luck Shot, arredondado para baixo no centavo. */
export const premioLuck = (/** @type {number} */ entrada, /** @type {number} */ mult) => Math.floor(entrada * mult);
