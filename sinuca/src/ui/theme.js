/**
 * TEMA — valores do canvas que não dependem de skin. Madeira, pano, bolas e
 * tacos agora vêm de skins.js; as cores das telas, das variáveis CSS no topo
 * de styles.css. O motor não sabe que cor nada tem.
 */

import { SKINS } from './skins.js';

export const TEMA = {
  fonte: "'Outfit', system-ui, sans-serif",
  borracha: 0.72,             // quão mais escura que o pano é a tabela
  linhas: 'rgba(255,255,255,.22)',
  /** pano padrão de cada modo (a skin "Cor do modo") */
  pano: { '8ball': '#1d6a9c', '9ball': '#17766f', sinuca: '#1d7a4a', luck: '#1a4f86' },
  guia: { ok: 'rgba(255,255,255,.92)', erro: '#ff5b4b' },
  dourada: '#e6b73f',
  cantada: '#ffd447',

  /**
   * Cor e tipo da bola para ícones do HUD.
   * @param {string} regra @param {number} n @param {string} [skinId]
   */
  bola(regra, n, skinId = 'resina') {
    const skin = SKINS.bolas.find((s) => s.id === skinId) ?? SKINS.bolas[0];
    if (n === 0) return { cor: skin.branca, listrada: false, rotulo: '' };
    if (n === 16) return { cor: this.dourada, listrada: false, rotulo: '★' };
    if (regra === 'sinuca') return { cor: skin.sinuca[n], listrada: false, rotulo: String(n) };
    return { cor: skin.pool[n > 8 ? n - 8 : n], listrada: n > 8, rotulo: String(n) };
  },
};
