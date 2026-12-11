/**
 * 8-ball ("sinuca padrão", bola 8). Base nas regras mundiais (WPA), com
 * simplificações de jogo online: cantada só na bola 8 (caçapa), sem cantada
 * nas outras; sem regra das 4 tabelas na saída.
 *
 * Estado da regra (m.rs): { grupos: [g0, g1], saida: boolean }
 *   grupo: 'lisas' (1–7) | 'listradas' (9–15) | null (mesa aberta)
 */

import { trianguloOito, recolocaNoPe, naMesa } from './comum.js';

const doGrupo = (/** @type {number} */ n, /** @type {string|null} */ g) => (g === 'lisas' ? n >= 1 && n <= 7 : g === 'listradas' ? n >= 9 && n <= 15 : false);

/** @typedef {import('../match.js').Partida} Partida */

/** Bolas do grupo do time ainda na mesa. */
function restantes(/** @type {Partida} */ m, /** @type {number} */ time) {
  const g = m.rs.grupos[time];
  return g ? naMesa(m.mundo.bolas).filter((n) => doGrupo(n, g)) : [];
}

export const OITO = {
  id: '8ball',
  nome: '8-ball',
  resumo: 'Lisas contra listradas. Encaçape o seu grupo e depois a 8 na caçapa cantada.',

  /** @param {{s:number}} rng */
  monta(rng) {
    return { bolas: trianguloOito(rng), rs: { grupos: [null, null], saida: true }, zona: /** @type {const} */ ('cabeceira') };
  },

  /** Bolas que podem ser tocadas primeiro pelo time da vez. @param {Partida} m */
  alvosLegais(m) {
    const t = m.time;
    if (m.rs.saida) return naMesa(m.mundo.bolas);
    const g = m.rs.grupos[t];
    if (!g) return naMesa(m.mundo.bolas).filter((n) => n !== 8);
    const r = restantes(m, t);
    return r.length ? r : [8];
  },

  /** Precisa cantar caçapa? (só quando o time está na 8) @param {Partida} m */
  precisaCacapa(m) {
    return !m.rs.saida && !!m.rs.grupos[m.time] && restantes(m, m.time).length === 0;
  },

  /** Retrato antes da tacada, usado na avaliação. @param {Partida} m */
  antes(m) {
    return { alvos: OITO.alvosLegais(m), naOito: OITO.precisaCacapa(m), saida: m.rs.saida };
  },

  /**
   * @param {Partida} m
   * @param {import('../physics.js').Eventos} ev
   * @param {{cacapa?:number}} tacada
   * @returns {import('../match.js').Resultado}
   */
  avalia(m, ev, tacada) {
    const eu = m.time, ele = 1 - eu, a = m.antes;
    const caidas = ev.caidas.map((c) => c.n);
    const caiuBranca = caidas.includes(0);
    const oito = ev.caidas.find((c) => c.n === 8);
    const objetos = caidas.filter((n) => n !== 0 && n !== 8);
    /** @type {string|null} */ let falta = null;
    if (caiuBranca) falta = 'A branca caiu';
    else if (ev.primeira === null) falta = 'Nenhuma bola foi tocada';
    else if (!a.saida && !a.alvos.includes(ev.primeira)) falta = ev.primeira === 8 ? 'Tocou primeiro na bola 8' : 'Tocou primeiro na bola errada';
    else if (!a.saida && caidas.length === 0 && ev.tabelasDepois === 0) falta = 'Nenhuma bola bateu na tabela depois do contato';

    /** @type {string[]} */ const msgs = [];
    if (oito) {
      if (a.saida) {
        recolocaNoPe(m.mundo.bolas, 8);
        msgs.push('A 8 caiu na saída e voltou para a marca');
      } else {
        const cantadaCerta = tacada.cacapa == null || tacada.cacapa === oito.cacapa;
        if (a.naOito && !falta && cantadaCerta) return { falta: null, continua: false, bolaNaMao: null, reposicionar: [], vencedor: eu, msgs: ['encaçapou a bola 8'] };
        const motivo = !a.naOito ? 'encaçapou a 8 antes da hora' : falta ? `${falta.toLowerCase()} na tacada da 8` : 'a 8 caiu na caçapa errada';
        return { falta, continua: false, bolaNaMao: null, reposicionar: [], vencedor: ele, msgs: [motivo] };
      }
    }

    // define grupos na mesa aberta
    if (!a.saida && !m.rs.grupos[eu] && !falta && objetos.length) {
      const g = objetos[0] < 8 ? 'lisas' : 'listradas';
      m.rs.grupos[eu] = g;
      m.rs.grupos[ele] = g === 'lisas' ? 'listradas' : 'lisas';
      msgs.push(`grupo: ${g}`);
    }
    let continua = false;
    if (!falta) {
      continua = a.saida ? objetos.length > 0 : objetos.some((n) => doGrupo(n, m.rs.grupos[eu]));
    }
    m.rs.saida = false;
    return { falta, continua, bolaNaMao: falta ? 'qualquer' : null, reposicionar: [], vencedor: null, msgs };
  },

  /** Placar para a interface. @param {Partida} m */
  placar(m) {
    return [0, 1].map((t) => {
      const g = m.rs.grupos[t];
      return { texto: g ? (restantes(m, t).length ? g : 'na 8') : 'mesa aberta', bolas: g ? (restantes(m, t).length ? restantes(m, t) : [8]) : [] };
    });
  },
};
