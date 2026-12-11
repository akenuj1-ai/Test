/**
 * TEMA — todo o visual do canvas mora aqui. Para trocar a aparência do jogo,
 * mexa neste arquivo e nas variáveis do topo de styles.css; o motor não sabe
 * que cor nada tem.
 *
 * Bolas: `bola(regra, n)` devolve { cor, listrada, rotulo }.
 */

const CORES_POOL = ['#f4f1e6', '#f2c12e', '#1f4fb5', '#d42a2a', '#5b2a86', '#f07a1a', '#1c8a4a', '#7a1f1f', '#141414'];
const CORES_SINUCA = ['#f4f1e6', '#c8102e', '#f5c400', '#14804a', '#6b3a1f', '#1e4fc2', '#ef7fb0', '#121212'];

export const TEMA = {
  fonte: 'Inter, system-ui, sans-serif',
  madeira: ['#7a3318', '#4a1d10', '#2e110a'],
  borracha: 0.7,              // quão mais escura que o pano é a tabela
  bocal: '#050505',
  diamante: '#efe3c2',
  linhas: '#ffffff26',
  /** pano por regra */
  pano: { '8ball': '#1f5f8f', '9ball': '#16706a', sinuca: '#1f7a4a', luck: '#174f7d' },
  guia: { ok: '#ffffffd9', erro: '#ff5b4b', fraca: '#ffffff66' },
  taco: { ponteira: '#3d8fd1', ferrula: '#f1e3c2', haste: '#d6b176', cabo: '#2b1309', fim: '#120804' },
  luck: { ficha: '#000000a0', aro: '#e3b23c', texto: '#ffe28a', quente: '#ffd447' },
  dourada: '#e3b23c',
  cantada: '#ffd447',

  /** @param {string} regra @param {number} n */
  bola(regra, n) {
    if (n === 0) return { cor: CORES_POOL[0], listrada: false, rotulo: '' };
    if (n === 16) return { cor: this.dourada, listrada: false, rotulo: '★' };
    if (regra === 'sinuca') return { cor: CORES_SINUCA[n], listrada: false, rotulo: String(n) };
    return { cor: CORES_POOL[n > 8 ? n - 8 : n], listrada: n > 8, rotulo: String(n) };
  },
};
