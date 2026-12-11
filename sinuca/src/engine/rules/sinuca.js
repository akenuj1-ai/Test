/**
 * Sinuca brasileira — regras da Confederação Brasileira de Bilhar e Sinuca
 * (consolidação de 10/11/2012), adaptadas para jogo eletrônico.
 *
 * Bolas: vermelha 1, amarela 2, verde 3, marrom 4, azul 5, rosa 6, preta 7.
 * "Bola da vez" é a de menor valor na mesa.
 *
 * Fases do turno (m.rs.fase):
 *   normal       início do turno: bola da vez (livre) ou qualquer colorida "com castigo"
 *   livre        acabou de converter a bola da vez: pode jogar uma colorida livre (art. 1º, 8)
 *   extra        converteu a colorida livre: pode jogar outra colorida com castigo, ou a da vez
 *   obrigatoria  converteu colorida com castigo: tem que jogar a bola da vez (art. 1º, 7)
 *
 * Toda colorida convertida volta para a marca; só a da vez convertida
 * licitamente sai da mesa (art. 1º, 9). Falta técnica: 7 pontos para o
 * adversário e perda da vez (art. 7º). O adversário pode "passar a vez"
 * depois de falta ou de colorida jogada sem converter (art. 4º).
 * Encerramento (art. 9º): 7 convertida definitivamente, ou diferença maior
 * que 46 (da vez 5), 27 (da vez 6) ou 7 (da vez 7). Empate: partida
 * complementar só com a bola 7.
 *
 * Fora do jogo eletrônico (não se aplicam): bi-toque, carretão, bola fora da
 * mesa, faltas disciplinares. A "cantada" vira a escolha da bola visada.
 */

import { W, H } from '../config.js';
import { novaBola, posicaoLivre } from '../physics.js';
import { BAULK, RAIO_D, naMesa } from './comum.js';
import { inteiro } from '../rng.js';

/** Marcas (art. 1º, 11 e regulamento): saída à esquerda, "direita" é y maior. */
export const MARCAS = {
  1: { x: W * 0.75, y: (H / 2 + H) / 2 },   // vermelha: linha da rosa, entre ela e a tabela lateral direita
  2: { x: BAULK, y: H / 2 + RAIO_D },        // amarela: ponta direita do D
  3: { x: BAULK, y: H / 2 - RAIO_D },        // verde: ponta esquerda do D
  4: { x: BAULK, y: H / 2 },                 // marrom: centro da linha de saída
  5: { x: W / 2, y: H / 2 },                 // azul: centro da mesa
  6: { x: W * 0.75, y: H / 2 },              // rosa
  7: { x: W - 91, y: H / 2 },                // preta
};
export const PONTO_NEUTRO = { x: BAULK - RAIO_D, y: H / 2 };
export const PENA = 7;

/** @typedef {import('../match.js').Partida} Partida */

const vezDe = (/** @type {Partida} */ m) => Math.min(...naMesa(m.mundo.bolas));

/** Põe a bola n de volta: na própria marca, ou na desocupada de maior valor, ou no ponto neutro. */
export function reporNaMarca(/** @type {import('../physics.js').Bola[]} */ bolas, /** @type {number} */ n) {
  const b = bolas.find((o) => o.n === n);
  if (!b) return;
  b.fora = false; b.cacapa = -1; b.vx = b.vy = b.rx = b.ry = b.sz = 0;
  const tenta = [n, 7, 6, 5, 4, 3, 2, 1].filter((k, i, a) => a.indexOf(k) === i);
  for (const k of tenta) {
    const p = MARCAS[/** @type {1} */ (k)];
    if (posicaoLivre(bolas, p.x, p.y, n)) { b.x = p.x; b.y = p.y; return; }
  }
  b.x = PONTO_NEUTRO.x; b.y = PONTO_NEUTRO.y;
  while (!posicaoLivre(bolas, b.x, b.y, n) && b.x > 13) b.x -= 1;
}

function montaBolas() {
  const bolas = [novaBola(0, BAULK - 40, H / 2 + 40)];
  for (let n = 1; n <= 7; n++) { const p = MARCAS[/** @type {1} */ (n)]; bolas.push(novaBola(n, p.x, p.y)); }
  return bolas;
}

/** Fim por diferença de pontos (art. 9º, 1, c). */
export function decidido(/** @type {Partida} */ m) {
  const [a, b] = m.rs.pontos, dif = Math.abs(a - b);
  const resta = naMesa(m.mundo.bolas);
  if (!resta.length) return a === b ? 'empate' : a > b ? 0 : 1;
  const vez = Math.min(...resta);
  if ((vez === 5 && dif > 46) || (vez === 6 && dif > 27) || (vez === 7 && dif > 7)) return a > b ? 0 : 1;
  return null;
}

export const SINUCA = {
  id: 'sinuca',
  nome: 'Sinuca brasileira',
  resumo: 'Sete bolas de 1 a 7 pontos. Jogue a bola da vez, ou arrisque uma colorida valendo castigo de 7 pontos.',

  monta() {
    return {
      bolas: montaBolas(),
      rs: { pontos: [0, 0], fase: 'normal', saida: true, recusa: false, desempate: false },
      zona: /** @type {const} */ ('D'),
    };
  },

  /** Bolas que o time da vez pode escolher como visada. @param {Partida} m */
  opcoesVisada(m) {
    const vez = vezDe(m);
    if (m.rs.saida || m.rs.fase === 'obrigatoria' || m.rs.desempate) return [vez];
    return naMesa(m.mundo.bolas);
  },

  /** @param {Partida} m */
  visadaPadrao(m) { return vezDe(m); },

  /** Essa visada vale castigo se não for convertida? @param {Partida} m @param {number} n */
  castigo(m, n) {
    return n !== vezDe(m) && (m.rs.fase === 'normal' || m.rs.fase === 'extra');
  },

  /** Para a linha-guia: a visada é o único primeiro toque legal. @param {Partida} m */
  alvosLegais(m) { return [m.visada ?? vezDe(m)]; },

  precisaCacapa() { return false; },

  /** @param {Partida} m */
  antes(m) {
    const vez = vezDe(m), visada = m.visada ?? vez;
    return { vez, visada, fase: m.rs.fase, castigo: SINUCA.castigo(m, visada), saida: m.rs.saida };
  },

  /**
   * @param {Partida} m
   * @param {import('../physics.js').Eventos} ev
   * @returns {import('../match.js').Resultado}
   */
  avalia(m, ev) {
    const eu = m.time, ele = 1 - eu, a = m.antes, rs = m.rs;
    const caidas = ev.caidas.map((c) => c.n);
    const objetos = caidas.filter((n) => n !== 0);
    /** @type {string|null} */ let falta = null;
    if (caidas.includes(0)) falta = 'A branca caiu';
    else if (ev.primeira === null) falta = 'Não tocou em nenhuma bola';
    else if (ev.primeira !== a.visada) falta = `Tocou primeiro na ${ev.primeira} e não na ${a.visada}`;
    else if (objetos.length >= 2) falta = 'Encaçapou duas ou mais bolas';
    else if (objetos.length === 1 && objetos[0] !== a.visada) falta = `Encaçapou a ${objetos[0]}, que não era a visada`;
    else if (a.castigo && !objetos.includes(a.visada)) falta = `Não converteu a ${a.visada} (castigo)`;

    rs.recusa = false;
    // saída: repete sem penalidade se a 1 cair ou houver falta (art. 2º, 3)
    if (a.saida) {
      if (falta || objetos.length) return { falta: null, continua: true, bolaNaMao: 'D', reposicionar: [], vencedor: null, repetir: true, msgs: ['Saída repetida: a 1 caiu ou houve falta'] };
      rs.saida = false; rs.fase = 'normal';
      return { falta: null, continua: false, bolaNaMao: null, reposicionar: [], vencedor: null, msgs: [] };
    }

    if (falta) {
      rs.pontos[ele] += PENA;
      rs.fase = 'normal';
      rs.recusa = true;
      const fim = rs.desempate ? ele : decidido(m);
      const msgs = [`+${PENA} para o adversário`];
      if (typeof fim === 'number') msgs.unshift(`venceu nos pontos (${rs.pontos[0]} × ${rs.pontos[1]})`);
      return { falta, continua: false, bolaNaMao: caidas.includes(0) ? 'D' : null, reposicionar: objetos.sort((x, y) => y - x), vencedor: typeof fim === 'number' ? fim : null, msgs };
    }

    if (objetos.includes(a.visada)) {
      rs.pontos[eu] += a.visada;
      /** @type {number[]} */ let repor = [];
      if (a.visada === a.vez && a.fase !== 'livre') {
        rs.fase = 'livre';            // a da vez sai da mesa de vez
      } else {
        repor = [a.visada];           // colorida volta para a marca
        rs.fase = a.fase === 'livre' ? 'extra' : 'obrigatoria';
      }
      for (const n of repor) reporNaMarca(m.mundo.bolas, n);
      const fim = decidido(m);
      if (fim === 'empate') {
        // partida complementar: só a 7, branca na mão no D, saída sorteada
        rs.desempate = true; rs.fase = 'normal';
        reporNaMarca(m.mundo.bolas, 7);
        return { falta: null, continua: false, bolaNaMao: 'D', reposicionar: [], vencedor: null, proximoTime: inteiro(m.rng, 2), msgs: ['Empate! Partida complementar só com a bola 7'] };
      }
      const msgs = [`+${a.visada}`];
      if (typeof fim === 'number') msgs.unshift(`venceu nos pontos (${rs.pontos[0]} × ${rs.pontos[1]})`);
      return { falta: null, continua: true, bolaNaMao: null, reposicionar: [], vencedor: typeof fim === 'number' ? fim : null, msgs };
    }

    // errou sem falta: passa a vez; colorida sem converter permite recusa (art. 4º, b)
    rs.recusa = a.visada !== a.vez;
    rs.fase = 'normal';
    return { falta: null, continua: false, bolaNaMao: null, reposicionar: [], vencedor: null, msgs: [] };
  },

  /** @param {Partida} m */
  placar(m) {
    return [0, 1].map((t) => ({ texto: `${m.rs.pontos[t]} pts`, pontos: m.rs.pontos[t], bolas: [] }));
  },

  /** Montagem para repetir a saída. */
  remonta() { return montaBolas(); },

  repor: reporNaMarca,
};
