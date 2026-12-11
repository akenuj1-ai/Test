/**
 * Partida: turnos, times (1v1 e 2v2), bola na mão, validação e histórico.
 *
 * Tudo o que muda o estado entra por aqui e fica registrado em `m.hist`.
 * Como a física tem passo fixo e o sorteio é semeado, `refazPartida(config,
 * hist)` reconstrói exatamente o mesmo jogo — é o que o servidor usa para
 * conferir um resultado sem confiar no celular do jogador.
 */

import { criaMundo, tacar, passo, continua, simula } from './physics.js';
import { TACOS } from './config.js';
import { criaRng, inteiro } from './rng.js';
import { ZONAS, colocacaoValida, lugarNaZona, recolocaNoPe } from './rules/comum.js';
import { OITO } from './rules/oito.js';
import { NOVE } from './rules/nove.js';
import { SINUCA, PENA, decidido } from './rules/sinuca.js';

export const REGRAS = { '8ball': OITO, '9ball': NOVE, sinuca: SINUCA };

/**
 * @typedef {{ nome:string, time:0|1, ctrl:'local'|'bot'|'remoto', nivel?:number }} Assento
 * @typedef {{ ang:number, forca:number, efeitoX?:number, efeitoY?:number, branca?:{x:number,y:number}, visada?:number, cacapa?:number }} Tacada
 * @typedef {{ tipo:'tacada', t:Tacada } | { tipo:'recusa' } | { tipo:'tempo' } | { tipo:'abandono', time:0|1 }} Entrada
 * @typedef {{ falta:string|null, continua:boolean, bolaNaMao:keyof typeof ZONAS|null, reposicionar:number[], vencedor:0|1|null, msgs:string[], repetir?:boolean, proximoTime?:number }} Resultado
 * @typedef {{
 *   regra:'8ball'|'9ball'|'sinuca', seed:number, rng:{s:number}, mundo:import('./physics.js').Mundo, rs:any,
 *   time:0|1, ptr:[number,number], ordem:[number[],number[]], assentos:Assento[],
 *   bolaNaMao:keyof typeof ZONAS|null, fase:'mira'|'rolando'|'fim', vencedor:0|1|null, motivo:string,
 *   antes:any, visada:number|null, hist:Entrada[], taco:keyof typeof TACOS, ultimo:Resultado|null, tacadaAtual:Tacada|null, nTacadas:number
 * }} Partida
 */

/** @param {Partida} m */
export const regraDe = (m) => REGRAS[m.regra];

/**
 * @param {{ regra:'8ball'|'9ball'|'sinuca', assentos:Assento[], seed:number, taco?:keyof typeof TACOS }} c
 * @returns {Partida}
 */
export function criaPartida(c) {
  const regra = REGRAS[c.regra];
  if (!regra) throw new Error(`regra desconhecida: ${c.regra}`);
  const times = new Set(c.assentos.map((a) => a.time));
  if (times.size !== 2) throw new Error('a partida precisa de dois times');
  const rng = criaRng(c.seed);
  const mont = regra.monta(rng);
  /** @type {[number[],number[]]} */ const ordem = [[], []];
  c.assentos.forEach((a, i) => ordem[a.time].push(i));
  /** @type {Partida} */
  const m = {
    regra: c.regra, seed: c.seed, rng, mundo: criaMundo(mont.bolas), rs: mont.rs,
    time: /** @type {0|1} */ (inteiro(rng, 2)), ptr: [0, 0], ordem, assentos: c.assentos,
    bolaNaMao: mont.zona, fase: 'mira', vencedor: null, motivo: '', antes: null, visada: null,
    hist: [], taco: c.taco ?? 'padrao', ultimo: null, tacadaAtual: null, nTacadas: 0,
  };
  poeBrancaNaZona(m);
  m.visada = visadaPadrao(m);
  return m;
}

/** Índice do assento que joga agora. @param {Partida} m */
export function assentoDaVez(m) {
  const lista = m.ordem[m.time];
  return lista[m.ptr[m.time] % lista.length];
}

/** @param {Partida} m */
const branca = (m) => /** @type {import('./physics.js').Bola} */ (m.mundo.bolas.find((b) => b.n === 0));

/** @param {Partida} m */
function poeBrancaNaZona(m) {
  if (!m.bolaNaMao) return;
  const c = branca(m);
  if (!c.fora && colocacaoValida(m.mundo.bolas, m.bolaNaMao, c.x, c.y)) return;
  c.fora = false; c.cacapa = -1;
  const p = lugarNaZona(m.mundo.bolas, m.bolaNaMao);
  c.x = p.x; c.y = p.y;
}

/** Visada padrão (só sinuca). @param {Partida} m */
function visadaPadrao(m) {
  const r = regraDe(m);
  return 'visadaPadrao' in r ? r.visadaPadrao(m) : null;
}

/** Opções de visada (só sinuca), ou null. @param {Partida} m @returns {number[]|null} */
export function opcoesVisada(m) {
  const r = regraDe(m);
  return 'opcoesVisada' in r ? r.opcoesVisada(m) : null;
}

/** Bolas que podem ser tocadas primeiro (para a linha-guia). @param {Partida} m */
export function alvosLegais(m) { return regraDe(m).alvosLegais(m); }

/** @param {Partida} m */
export function precisaCacapa(m) { return regraDe(m).precisaCacapa(m); }

/** Valor de castigo da visada atual (sinuca), ou 0. @param {Partida} m */
export function castigoAtual(m) {
  return m.regra === 'sinuca' && m.visada != null && SINUCA.castigo(m, m.visada) ? PENA : 0;
}

/** Pode passar a vez agora (sinuca, art. 4º)? @param {Partida} m */
export function podeRecusar(m) {
  return m.regra === 'sinuca' && m.fase === 'mira' && !!m.rs.recusa;
}

/**
 * Confere uma tacada antes de aceitá-la. É a mesma função que o servidor roda.
 * @param {Partida} m @param {Tacada} t @returns {string|null} motivo da recusa
 */
export function validaTacada(m, t) {
  if (m.fase !== 'mira') return 'não é hora de tacar';
  const num = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v);
  if (!num(t.ang) || !num(t.forca)) return 'tacada malformada';
  if (t.forca < 0 || t.forca > 1) return 'força fora do limite';
  const ex = t.efeitoX ?? 0, ey = t.efeitoY ?? 0;
  if (!num(ex) || !num(ey) || Math.hypot(ex, ey) > 1.0001) return 'efeito fora do limite';
  if (t.branca) {
    if (!m.bolaNaMao) return 'sem bola na mão';
    if (!num(t.branca.x) || !num(t.branca.y) || !colocacaoValida(m.mundo.bolas, m.bolaNaMao, t.branca.x, t.branca.y)) return `branca tem que ficar ${ZONAS[m.bolaNaMao].nome}, sem encostar em outra bola`;
  }
  const ops = opcoesVisada(m);
  if (ops) {
    const v = t.visada ?? visadaPadrao(m);
    if (v == null || !ops.includes(v)) return 'bola visada inválida';
  }
  if (precisaCacapa(m)) {
    if (!Number.isInteger(t.cacapa) || /** @type {number} */ (t.cacapa) < 0 || /** @type {number} */ (t.cacapa) > 5) return 'cante a caçapa da bola 8';
  }
  return null;
}

/** Aceita a tacada e põe a branca em movimento. @param {Partida} m @param {Tacada} t */
export function iniciaTacada(m, t) {
  const erro = validaTacada(m, t);
  if (erro) throw new Error(erro);
  /** @type {Tacada} */
  const limpa = { ang: t.ang, forca: t.forca, efeitoX: t.efeitoX ?? 0, efeitoY: t.efeitoY ?? 0 };
  if (t.branca) { limpa.branca = { x: t.branca.x, y: t.branca.y }; const c = branca(m); c.x = t.branca.x; c.y = t.branca.y; }
  if (opcoesVisada(m)) { limpa.visada = t.visada ?? /** @type {number} */ (visadaPadrao(m)); m.visada = limpa.visada; }
  if (precisaCacapa(m)) limpa.cacapa = t.cacapa;
  m.antes = regraDe(m).antes(m);
  m.hist.push({ tipo: 'tacada', t: limpa });
  m.tacadaAtual = limpa;
  m.bolaNaMao = null;
  m.fase = 'rolando';
  tacar(m.mundo, limpa, TACOS[m.taco]);
}

/** Avança `n` passos fixos. Devolve true enquanto algo se mexe. @param {Partida} m @param {number} n */
export function avanca(m, n) {
  for (let i = 0; i < n; i++) {
    if (!continua(m.mundo)) return false;
    passo(m.mundo);
  }
  return continua(m.mundo);
}

/** Tudo parou: aplica a regra. @param {Partida} m @returns {Resultado} */
export function concluiTacada(m) {
  if (m.fase !== 'rolando') throw new Error('nenhuma tacada em andamento');
  const res = regraDe(m).avalia(m, m.mundo.ev, /** @type {Tacada} */ (m.tacadaAtual));
  aplica(m, res);
  return res;
}

/** @param {Partida} m */
function passaVez(m) {
  m.ptr[m.time]++;
  m.time = /** @type {0|1} */ (1 - m.time);
}

/** @param {Partida} m @param {Resultado} res */
function aplica(m, res) {
  const r = regraDe(m);
  m.nTacadas++;
  m.tacadaAtual = null;
  const repor = 'repor' in r ? r.repor : recolocaNoPe;
  for (const n of res.reposicionar) repor(m.mundo.bolas, n);
  if (res.repetir && 'remonta' in r) {
    m.mundo.bolas = r.remonta();
  }
  m.ultimo = res;
  if (res.vencedor !== null) {
    m.fase = 'fim';
    m.vencedor = res.vencedor;
    m.motivo = res.msgs[0] ?? '';
    return;
  }
  if (res.proximoTime != null) m.time = /** @type {0|1} */ (res.proximoTime);
  else if (!res.continua) passaVez(m);
  const c = branca(m);
  m.bolaNaMao = res.bolaNaMao ?? (c.fora ? 'qualquer' : null);
  poeBrancaNaZona(m);
  m.fase = 'mira';
  m.visada = visadaPadrao(m);
}

/** Passa a vez ao adversário (sinuca, art. 4º). @param {Partida} m */
export function recusar(m) {
  if (!podeRecusar(m)) throw new Error('não pode passar a vez agora');
  m.hist.push({ tipo: 'recusa' });
  m.rs.recusa = false;
  passaVez(m);
  m.visada = visadaPadrao(m);
}

/** O relógio de tacada acabou: falta. @param {Partida} m @returns {Resultado} */
export function estourouTempo(m) {
  if (m.fase !== 'mira') throw new Error('não é hora de tacar');
  m.hist.push({ tipo: 'tempo' });
  /** @type {Resultado} */
  let res;
  const zonaSaida = m.regra === 'sinuca' ? 'D' : 'cabeceira';
  if (m.rs.saida) {
    // na saída, só passa a saída ao adversário
    res = { falta: 'Tempo esgotado', continua: false, bolaNaMao: zonaSaida, reposicionar: [], vencedor: null, msgs: [] };
  } else if (m.regra === 'sinuca') {
    m.rs.pontos[1 - m.time] += PENA; m.rs.fase = 'normal'; m.rs.recusa = true;
    const fim = m.rs.desempate ? 1 - m.time : decidido(m);
    res = { falta: 'Tempo esgotado', continua: false, bolaNaMao: null, reposicionar: [], vencedor: typeof fim === 'number' ? /** @type {0|1} */ (fim) : null, msgs: [`+${PENA} para o adversário`] };
  } else if (m.regra === '9ball') {
    m.rs.faltas[m.time]++;
    const perdeu = m.rs.faltas[m.time] >= 3;
    res = { falta: 'Tempo esgotado', continua: false, bolaNaMao: 'qualquer', reposicionar: [], vencedor: perdeu ? /** @type {0|1} */ (1 - m.time) : null, msgs: perdeu ? ['fez três faltas seguidas'] : [] };
  } else {
    res = { falta: 'Tempo esgotado', continua: false, bolaNaMao: 'qualquer', reposicionar: [], vencedor: null, msgs: [] };
  }
  aplica(m, res);
  return res;
}

/** Um time desiste. @param {Partida} m @param {0|1} time */
export function abandona(m, time) {
  m.hist.push({ tipo: 'abandono', time });
  m.fase = 'fim';
  m.vencedor = /** @type {0|1} */ (1 - time);
  m.motivo = 'abandonou a mesa';
}

/** Cópia independente, sem histórico (para o bot simular). @param {Partida} m @returns {Partida} */
export function clona(m) {
  return {
    ...m,
    rng: { s: m.rng.s },
    mundo: { bolas: m.mundo.bolas.map((b) => ({ ...b })), ev: { ...m.mundo.ev, caidas: [...m.mundo.ev.caidas], tocadas: [...m.mundo.ev.tocadas] }, passos: m.mundo.passos, aoSom: null },
    rs: JSON.parse(JSON.stringify(m.rs)),
    ptr: [m.ptr[0], m.ptr[1]],
    hist: [],
    antes: m.antes && JSON.parse(JSON.stringify(m.antes)),
  };
}

/** Simula uma tacada numa cópia, até parar. @param {Partida} m @param {Tacada} t */
export function simulaTacada(m, t) {
  const c = clona(m);
  iniciaTacada(c, t);
  simula(c.mundo);
  const res = concluiTacada(c);
  return { m: c, res };
}

/**
 * Refaz a partida inteira a partir da configuração e do histórico.
 * @param {{ regra:'8ball'|'9ball'|'sinuca', assentos:Assento[], seed:number, taco?:keyof typeof TACOS }} config
 * @param {Entrada[]} hist
 */
export function refazPartida(config, hist) {
  const m = criaPartida(config);
  for (const e of hist) {
    if (m.fase === 'fim') throw new Error('histórico continua depois do fim');
    if (e.tipo === 'tacada') { iniciaTacada(m, e.t); simula(m.mundo); concluiTacada(m); }
    else if (e.tipo === 'recusa') recusar(m);
    else if (e.tipo === 'tempo') estourouTempo(m);
    else if (e.tipo === 'abandono') abandona(m, e.time);
    else throw new Error('entrada desconhecida');
  }
  return m;
}
