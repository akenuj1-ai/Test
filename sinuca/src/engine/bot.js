/**
 * Bot. Para cada bola legal × caçapa calcula a "bola fantasma", descarta o
 * que está bloqueado, e então SIMULA as melhores com a física real, variando
 * força e efeito. Escolhe pelo resultado (encaçapou? fez falta? ganhou?) e,
 * nos níveis altos, pela posição em que a branca fica. Depois erra de
 * propósito conforme o nível.
 *
 * Usa um gerador próprio (não o da partida): a tacada escolhida entra no
 * histórico como qualquer outra, então o replay não depende do bot.
 */

import { BOT, R, W, H, MIRA_CACAPA } from './config.js';
import { caminhoLivre, lancaRaio } from './physics.js';
import { simulaTacada, alvosLegais, opcoesVisada, precisaCacapa } from './match.js';
import { colocacaoValida, lugarNaZona } from './rules/comum.js';
import { gauss } from './rng.js';

/** @typedef {import('./match.js').Partida} Partida @typedef {import('./match.js').Tacada} Tacada */

const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, v));

/**
 * Tacadas diretas possíveis da posição (cx,cy) nas bolas `alvos`.
 * @param {import('./physics.js').Bola[]} bolas @param {number} cx @param {number} cy @param {number[]} alvos
 */
export function candidatos(bolas, cx, cy, alvos) {
  /** @type {{ang:number, n:number, cacapa:number, corte:number, d1:number, d2:number, sc:number}[]} */
  const lista = [];
  for (const n of alvos) {
    const b = bolas.find((o) => o.n === n && !o.fora);
    if (!b) continue;
    MIRA_CACAPA.forEach((p, k) => {
      let dx = p.x - b.x, dy = p.y - b.y;
      const d2 = Math.hypot(dx, dy);
      dx /= d2; dy /= d2;
      if (p.meio && Math.abs(dy) < 0.55) return;
      const gx = b.x - dx * 2 * R, gy = b.y - dy * 2 * R;
      if (gx < R || gx > W - R || gy < R || gy > H - R) return;
      let ux = gx - cx, uy = gy - cy;
      const d1 = Math.hypot(ux, uy);
      if (d1 < 2) return;
      ux /= d1; uy /= d1;
      const corte = ux * dx + uy * dy;
      if (corte < 0.22) return;
      if (!caminhoLivre(bolas, cx, cy, gx, gy, [0, n]) || !caminhoLivre(bolas, b.x, b.y, p.x, p.y, [0, n])) return;
      let sc = corte ** 2.2 / (1 + d1 / 700 + d2 / 450);
      if (p.meio) sc *= Math.abs(dy);
      lista.push({ ang: Math.atan2(uy, ux), n, cacapa: k, corte, d1, d2, sc });
    });
  }
  return lista.sort((a, b) => b.sc - a.sc);
}

/** Força inicial estimada; a simulação refina. */
const forcaEstimada = (/** @type {number} */ d1, /** @type {number} */ d2, /** @type {number} */ corte) => clamp(0.18 + (d1 * 0.45 + d2 / Math.max(corte, 0.3)) / 1700, 0.15, 1);

/** Quantas boas opções o time tem na mesa `m` (para avaliar posição/defesa). @param {Partida} m */
function opcoes(m) {
  if (m.fase !== 'mira') return 0;
  if (m.bolaNaMao) return 6;
  const c = m.mundo.bolas.find((b) => b.n === 0);
  if (!c) return 0;
  const ops = opcoesVisada(m);
  const alvos = ops ? [Math.min(...ops)] : alvosLegais(m);
  return candidatos(m.mundo.bolas, c.x, c.y, alvos).filter((k) => k.sc > 0.25).length;
}

/**
 * Nota de um resultado simulado, do ponto de vista de `time`.
 * @param {Partida} antes @param {Partida} depois @param {import('./match.js').Resultado} res @param {number} time @param {boolean} posicao
 */
function nota(antes, depois, res, time, posicao) {
  if (res.vencedor === time) return 1e5;
  if (res.vencedor === 1 - time) return -1e5;
  let v = 0;
  if (antes.regra === 'sinuca') {
    v += (depois.rs.pontos[time] - antes.rs.pontos[time]) * 40 - (depois.rs.pontos[1 - time] - antes.rs.pontos[1 - time]) * 40;
    if (res.repetir) v -= 30;
  }
  if (res.falta) v -= antes.regra === 'sinuca' ? 60 : 400;
  const minhaVez = depois.fase === 'mira' && depois.time === time;
  if (minhaVez && !res.repetir) v += 220 + (posicao ? 25 * Math.min(6, opcoes(depois)) : 0);
  else if (!minhaVez) v -= (posicao ? 18 : 6) * Math.min(6, opcoes(depois));
  return v;
}

/** Melhor lugar para a branca com bola na mão. @param {Partida} m @param {number[]} alvos */
function colocaBranca(m, alvos) {
  const zona = /** @type {NonNullable<Partida['bolaNaMao']>} */ (m.bolaNaMao);
  const bolas = m.mundo.bolas;
  let melhor = { ...lugarNaZona(bolas, zona), sc: -1 };
  for (const n of alvos) {
    const b = bolas.find((o) => o.n === n && !o.fora);
    if (!b) continue;
    for (const p of MIRA_CACAPA) {
      let dx = p.x - b.x, dy = p.y - b.y;
      const d = Math.hypot(dx, dy); dx /= d; dy /= d;
      for (const th of [-0.4, 0, 0.4]) for (const L of [100, 170, 260]) {
        const a = Math.atan2(dy, dx) + th;
        const x = b.x - dx * 2 * R - Math.cos(a) * L, y = b.y - dy * 2 * R - Math.sin(a) * L;
        if (!colocacaoValida(bolas, zona, x, y)) continue;
        const c = candidatos(bolas, x, y, alvos)[0];
        if (c && c.sc > melhor.sc) melhor = { x, y, sc: c.sc };
      }
    }
  }
  return { x: melhor.x, y: melhor.y };
}

/**
 * Escolhe a tacada do bot.
 * @param {Partida} m @param {number} nivel 1..5 @param {{s:number}} rng gerador do bot
 * @returns {Tacada}
 */
export function planejaBot(m, nivel, rng) {
  const cfg = BOT[clamp(Math.round(nivel), 1, BOT.length - 1)];
  const time = m.time;
  const ops = opcoesVisada(m);
  const visadas = ops ?? [null];
  const todosAlvos = ops ?? alvosLegais(m);

  /** @type {{x:number,y:number}|undefined} */
  let branca;
  if (m.bolaNaMao) branca = m.rs.saida ? lugarNaZona(m.mundo.bolas, m.bolaNaMao) : colocaBranca(m, ops ? [Math.min(...ops)] : todosAlvos);
  const c = /** @type {import('./physics.js').Bola} */ (m.mundo.bolas.find((b) => b.n === 0));
  const cx = branca ? branca.x : c.x, cy = branca ? branca.y : c.y;
  const cantar = precisaCacapa(m);

  /** @type {{t:Tacada, v:number}|null} */
  let melhor = null;
  const prova = (/** @type {Tacada} */ t) => {
    try {
      const r = simulaTacada(m, t);
      const v = nota(m, r.m, r.res, time, cfg.posicao);
      if (!melhor || v > melhor.v) melhor = { t, v };
    } catch { /* tacada inválida: ignora */ }
  };
  const base = (/** @type {number} */ ang, /** @type {number} */ forca, /** @type {number} */ ey, /** @type {number|null} */ visada, /** @type {number|undefined} */ cacapa) => {
    /** @type {Tacada} */ const t = { ang, forca: clamp(forca, 0.05, 1), efeitoX: 0, efeitoY: ey };
    if (branca) t.branca = branca;
    if (visada != null) t.visada = visada;
    if (cantar) t.cacapa = cacapa ?? 0;
    return t;
  };

  if (m.rs.saida && m.regra !== 'sinuca') {
    // saída de 8/9: forte, no ápice
    const ap = /** @type {import('./physics.js').Bola} */ (m.mundo.bolas.find((b) => b.n === 1));
    melhor = { t: base(Math.atan2(ap.y - cy, ap.x - cx), 1, 0, null, undefined), v: 0 };
  } else if (m.rs.saida) {
    // saída da sinuca: tocar fino na vermelha sem encaçapar
    const v1 = /** @type {import('./physics.js').Bola} */ (m.mundo.bolas.find((b) => b.n === 1));
    const a0 = Math.atan2(v1.y - cy, v1.x - cx), d = Math.hypot(v1.x - cx, v1.y - cy);
    for (const off of [-0.8, -0.5, 0.5, 0.8]) for (const f of [0.3, 0.45]) prova(base(a0 + off * Math.asin(Math.min(1, 2 * R / d)), f, 0, 1, undefined));
  } else {
    /** @type {{ang:number, n:number, cacapa:number, corte:number, d1:number, d2:number, sc:number, visada:number|null}[]} */
    let cands = [];
    for (const vis of visadas) {
      const alvos = vis == null ? alvosLegais(m) : [vis];
      let lista = candidatos(m.mundo.bolas, cx, cy, alvos).map((k) => ({ ...k, visada: vis }));
      // na sinuca, colorida com castigo só se for fácil
      if (vis != null && ops) {
        const vez = Math.min(...ops);
        const castigo = vis !== vez && (m.rs.fase === 'normal' || m.rs.fase === 'extra');
        if (castigo) lista = lista.filter((k) => k.corte > 0.88 && k.d1 + k.d2 < 650 && nivel >= 3);
      }
      cands.push(...lista);
    }
    cands.sort((a, b) => b.sc - a.sc);
    cands = cands.slice(0, cfg.cand);
    const efeitos = cfg.efeito ? [0, 0.45, -0.45] : [0];
    for (const k of cands) {
      const f0 = forcaEstimada(k.d1, k.d2, k.corte);
      for (const mult of [0.85, 1.05, 1.35]) for (const ey of efeitos) prova(base(k.ang, f0 * mult, ey, k.visada, k.cacapa));
    }
    // defesa: se nada presta, procura um toque legal (direto, depois de tabela, depois varredura)
    if (!melhor || /** @type {{v:number}} */ (melhor).v < 0) {
      const alvoDef = ops ? [Math.min(...ops)] : todosAlvos;
      const ruim = () => !melhor || /** @type {{v:number}} */ (melhor).v <= -300;
      // direto: ângulos dentro da janela em que a branca ainda toca a bola
      for (const n of alvoDef) {
        const b = m.mundo.bolas.find((o) => o.n === n && !o.fora);
        if (!b) continue;
        const a0 = Math.atan2(b.y - cy, b.x - cx), d = Math.hypot(b.x - cx, b.y - cy);
        const w = Math.asin(Math.min(1, (2 * R) / d));
        for (let k = -8; k <= 8; k++) {
          const ang = a0 + (k / 9) * w;
          const r = lancaRaio(m.mundo.bolas, cx, cy, ang, 0);
          if (!r.bola || r.bola.n !== n) continue;
          for (const f of [0.25, 0.45]) prova(base(ang, f, 0, ops ? n : null, 0));
        }
      }
      // de tabela: mira na imagem espelhada da bola em cada tabela
      if (ruim()) {
        for (const n of alvoDef) {
          const b = m.mundo.bolas.find((o) => o.n === n && !o.fora);
          if (!b) continue;
          for (const [mx, my] of [[2 * R - b.x, b.y], [2 * (W - R) - b.x, b.y], [b.x, 2 * R - b.y], [b.x, 2 * (H - R) - b.y]]) {
            const a = Math.atan2(my - cy, mx - cx), w = Math.asin(Math.min(1, (2 * R) / Math.hypot(mx - cx, my - cy)));
            for (const k of [-0.6, 0, 0.6]) for (const f of [0.5, 0.8]) prova(base(a + k * w, f, 0, ops ? n : null, 0));
          }
        }
      }
      // último recurso: varredura
      if (ruim()) for (let i = 0; i < 90; i++) prova(base((i / 90) * Math.PI * 2, 0.6, 0, ops ? alvoDef[0] : null, 0));
    }
  }
  /** @type {Tacada} */
  const escolhida = melhor ? /** @type {{t:Tacada}} */ (melhor).t : base(Math.atan2(H / 2 - cy, W / 2 - cx), 0.4, 0, ops ? Math.min(...ops) : null, 0);

  // erro humano
  const erroSaida = m.rs.saida ? 0.4 : 1;
  return {
    ...escolhida,
    ang: escolhida.ang + gauss(rng) * cfg.erro * erroSaida * Math.PI / 180,
    forca: clamp(escolhida.forca * (1 + gauss(rng) * cfg.forca), 0.05, 1),
    efeitoY: clamp((escolhida.efeitoY ?? 0) + gauss(rng) * 0.05, -1, 1),
  };
}
