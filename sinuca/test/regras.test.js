import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criaPartida } from '../src/engine/match.js';
import { SINUCA, MARCAS } from '../src/engine/rules/sinuca.js';
import { OITO } from '../src/engine/rules/oito.js';
import { NOVE } from '../src/engine/rules/nove.js';
import { eventosVazios } from '../src/engine/physics.js';

const assentos = [{ nome: 'A', time: 0, ctrl: 'local' }, { nome: 'B', time: 1, ctrl: 'bot', nivel: 2 }];
/** Partida pronta para avaliar uma tacada "fictícia" do time 0. */
function partida(regra, ajusta = () => {}) {
  const m = criaPartida({ regra, assentos, seed: 1 });
  m.time = 0; m.rs.saida = false;
  const R = { sinuca: SINUCA, '8ball': OITO, '9ball': NOVE }[regra];
  ajusta(m);
  if (regra === 'sinuca' && m.visada == null) m.visada = R.visadaPadrao(m);
  m.antes = R.antes(m);
  return { m, R };
}
/** Eventos de uma tacada: primeira bola tocada e bolas que caíram (com caçapa). */
function ev(primeira, caidas = [], tabelas = 1, m) {
  const e = eventosVazios();
  e.primeira = primeira; e.tabelasDepois = tabelas;
  for (const [n, cacapa] of caidas) {
    e.caidas.push({ n, cacapa });
    if (m) { const b = m.mundo.bolas.find((o) => o.n === n); b.fora = true; b.cacapa = cacapa; }
  }
  return e;
}

// ---------------- sinuca brasileira ----------------
test('sinuca: converter a bola da vez soma os pontos, tira a bola da mesa e libera colorida livre', () => {
  const { m, R } = partida('sinuca', (m) => { m.visada = null; });
  const r = R.avalia(m, ev(1, [[1, 0]], 1, m));
  assert.equal(r.falta, null); assert.equal(r.continua, true);
  assert.equal(m.rs.pontos[0], 1); assert.equal(m.rs.fase, 'livre');
  assert.equal(m.mundo.bolas.find((b) => b.n === 1).fora, true);
});

test('sinuca: colorida convertida volta para a marca e vale os pontos', () => {
  const { m, R } = partida('sinuca', (m) => { m.rs.fase = 'livre'; m.mundo.bolas.find((b) => b.n === 1).fora = true; m.visada = 6; });
  const r = R.avalia(m, ev(6, [[6, 2]], 1, m));
  assert.equal(r.falta, null); assert.equal(r.continua, true);
  assert.deepEqual(r.reposicionar, []);
  const b6 = m.mundo.bolas.find((b) => b.n === 6);
  assert.equal(b6.fora, false); assert.equal(b6.x, MARCAS[6].x);
  assert.equal(m.rs.pontos[0], 6); assert.equal(m.rs.fase, 'extra');
});

test('sinuca: colorida com castigo não convertida dá 7 ao adversário e permite passar a vez', () => {
  const { m, R } = partida('sinuca', (m) => { m.visada = 5; });
  assert.equal(m.antes?.castigo ?? SINUCA.castigo(m, 5), true);
  const r = R.avalia(m, ev(5, [], 1, m));
  assert.match(r.falta, /castigo/);
  assert.equal(m.rs.pontos[1], 7); assert.equal(m.rs.recusa, true);
});

test('sinuca: errar a bola da vez não tem castigo, só passa a vez', () => {
  const { m, R } = partida('sinuca');
  const r = R.avalia(m, ev(1, [], 1, m));
  assert.equal(r.falta, null); assert.equal(r.continua, false); assert.deepEqual(m.rs.pontos, [0, 0]);
});

test('sinuca: tocar primeiro em outra bola, ou derrubar duas, é falta e as bolas voltam', () => {
  let { m, R } = partida('sinuca');
  assert.match(R.avalia(m, ev(3, [], 1, m)).falta, /primeiro/);
  ({ m, R } = partida('sinuca'));
  const r = R.avalia(m, ev(1, [[1, 0], [2, 3]], 1, m));
  assert.match(r.falta, /duas ou mais/);
  assert.deepEqual(r.reposicionar, [2, 1]);
});

test('sinuca: branca caída dá bola na mão no D ao adversário', () => {
  const { m, R } = partida('sinuca');
  const r = R.avalia(m, ev(1, [[0, 4]], 1, m));
  assert.match(r.falta, /branca/); assert.equal(r.bolaNaMao, 'D');
});

test('sinuca: saída repete sem penalidade se a vermelha cair', () => {
  const { m, R } = partida('sinuca', (m) => { m.rs.saida = true; });
  const r = R.avalia(m, ev(1, [[1, 5]], 1, m));
  assert.equal(r.repetir, true); assert.deepEqual(m.rs.pontos, [0, 0]);
});

test('sinuca: encerra quando a diferença passa do que resta (art. 9º)', () => {
  // só 6 e 7 na mesa, 30 × 2: converter a 6 deixa só a 7 (7 pontos) e 36 × 2 decide
  const { m, R } = partida('sinuca', (m) => { for (const b of m.mundo.bolas) if (b.n >= 1 && b.n <= 5) b.fora = true; m.rs.pontos = [30, 2]; m.visada = null; });
  const r = R.avalia(m, ev(6, [[6, 1]], 1, m));
  assert.equal(r.vencedor, 0);
  // 10 × 5 com a 7 da vez ainda não decide: errar a 7 só passa a vez
  const p2 = partida('sinuca', (m) => { for (const b of m.mundo.bolas) if (b.n >= 1 && b.n <= 6) b.fora = true; m.rs.pontos = [10, 5]; m.visada = null; });
  assert.equal(p2.R.avalia(p2.m, ev(7, [], 1, p2.m)).vencedor, null);
});

test('sinuca: empate depois da 7 vai para a partida complementar', () => {
  const { m, R } = partida('sinuca', (m) => { for (const b of m.mundo.bolas) if (b.n >= 1 && b.n <= 6) b.fora = true; m.rs.pontos = [20, 27]; m.visada = null; });
  const r = R.avalia(m, ev(7, [[7, 0]], 1, m));
  assert.equal(r.vencedor, null); assert.equal(m.rs.desempate, true);
  assert.equal(m.mundo.bolas.find((b) => b.n === 7).fora, false);
});

// ---------------- 8-ball ----------------
test('8-ball: primeira bola legal define o grupo', () => {
  const { m, R } = partida('8ball');
  const r = R.avalia(m, ev(3, [[3, 0]], 1, m), {});
  assert.equal(r.continua, true); assert.deepEqual(m.rs.grupos, ['lisas', 'listradas']);
});

test('8-ball: 8 antes da hora perde', () => {
  const { m, R } = partida('8ball', (m) => { m.rs.grupos = ['lisas', 'listradas']; });
  assert.equal(R.avalia(m, ev(2, [[8, 1]], 1, m), {}).vencedor, 1);
});

test('8-ball: na 8, caçapa errada perde e caçapa cantada vence', () => {
  const tira = (m) => { m.rs.grupos = ['lisas', 'listradas']; for (const b of m.mundo.bolas) if (b.n >= 1 && b.n <= 7) b.fora = true; };
  let { m, R } = partida('8ball', tira);
  assert.equal(R.avalia(m, ev(8, [[8, 2]], 1, m), { cacapa: 0 }).vencedor, 1);
  ({ m, R } = partida('8ball', tira));
  assert.equal(R.avalia(m, ev(8, [[8, 0]], 1, m), { cacapa: 0 }).vencedor, 0);
});

test('8-ball: nenhuma bola na tabela depois do contato é falta', () => {
  const { m, R } = partida('8ball');
  assert.match(R.avalia(m, ev(3, [], 0, m), {}).falta, /tabela/);
});

// ---------------- 9-ball ----------------
test('9-ball: tocar primeiro em outra que não a menor é falta', () => {
  const { m, R } = partida('9ball');
  assert.match(R.avalia(m, ev(4, [], 1, m)).falta, /bola 1/);
});

test('9-ball: 9 numa tacada legal vence; com falta volta para a marca', () => {
  let { m, R } = partida('9ball');
  assert.equal(R.avalia(m, ev(1, [[9, 3]], 1, m)).vencedor, 0);
  ({ m, R } = partida('9ball'));
  const r = R.avalia(m, ev(1, [[9, 3], [0, 1]], 1, m));
  assert.equal(r.vencedor, null); assert.equal(m.mundo.bolas.find((b) => b.n === 9).fora, false);
});

test('9-ball: três faltas seguidas perdem', () => {
  const { m, R } = partida('9ball', (m) => { m.rs.faltas = [2, 0]; });
  assert.equal(R.avalia(m, ev(null, [], 0, m)).vencedor, 1);
});
