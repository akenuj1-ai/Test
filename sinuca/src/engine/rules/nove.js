/**
 * 9-ball (WPA, simplificado: sem "push out").
 * Sempre toque primeiro na menor bola da mesa. Qualquer bola encaçapada numa
 * tacada legal mantém a vez. A 9 encaçapada legalmente — inclusive de
 * combinação ou na saída — ganha. Três faltas seguidas do mesmo time perdem.
 *
 * Estado (m.rs): { saida: boolean, faltas: [n0, n1] }
 */

import { losangoNove, recolocaNoPe, naMesa } from './comum.js';

/** @typedef {import('../match.js').Partida} Partida */

const menor = (/** @type {Partida} */ m) => Math.min(...naMesa(m.mundo.bolas));

export const NOVE = {
  id: '9ball',
  nome: '9-ball',
  resumo: 'Toque sempre primeiro na menor bola. Quem encaçapar a 9 numa tacada legal vence.',

  /** @param {{s:number}} rng */
  monta(rng) {
    return { bolas: losangoNove(rng), rs: { saida: true, faltas: [0, 0] }, zona: /** @type {const} */ ('cabeceira') };
  },

  /** @param {Partida} m */
  alvosLegais(m) { return [menor(m)]; },

  precisaCacapa() { return false; },

  /** @param {Partida} m */
  antes(m) { return { menor: menor(m), saida: m.rs.saida }; },

  /**
   * @param {Partida} m
   * @param {import('../physics.js').Eventos} ev
   * @returns {import('../match.js').Resultado}
   */
  avalia(m, ev) {
    const eu = m.time, ele = 1 - eu, a = m.antes;
    const caidas = ev.caidas.map((c) => c.n);
    /** @type {string|null} */ let falta = null;
    if (caidas.includes(0)) falta = 'A branca caiu';
    else if (ev.primeira === null) falta = 'Nenhuma bola foi tocada';
    else if (ev.primeira !== a.menor) falta = `Tinha que tocar primeiro na bola ${a.menor}`;
    else if (!a.saida && caidas.length === 0 && ev.tabelasDepois === 0) falta = 'Nenhuma bola bateu na tabela depois do contato';
    m.rs.saida = false;

    /** @type {string[]} */ const msgs = [];
    if (caidas.includes(9)) {
      if (!falta) return { falta: null, continua: false, bolaNaMao: null, reposicionar: [], vencedor: eu, msgs: ['encaçapou a bola 9'] };
      recolocaNoPe(m.mundo.bolas, 9);
      msgs.push('A 9 caiu com falta e voltou para a marca');
    }
    if (falta) {
      m.rs.faltas[eu]++;
      if (m.rs.faltas[eu] >= 3) return { falta, continua: false, bolaNaMao: null, reposicionar: [], vencedor: ele, msgs: ['fez três faltas seguidas'] };
      if (m.rs.faltas[eu] === 2) msgs.push('Atenção: mais uma falta seguida perde a partida');
      return { falta, continua: false, bolaNaMao: 'qualquer', reposicionar: [], vencedor: null, msgs };
    }
    m.rs.faltas[eu] = 0;
    return { falta: null, continua: caidas.some((n) => n !== 0), bolaNaMao: null, reposicionar: [], vencedor: null, msgs };
  },

  /** @param {Partida} m */
  placar(m) {
    const b = menor(m);
    return [0, 1].map((t) => ({ texto: m.rs.faltas[t] ? `${m.rs.faltas[t]} falta(s) seguida(s)` : '', bolas: t === m.time ? [b] : [] }));
  },
};
