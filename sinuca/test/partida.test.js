import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/engine/match.js';
import { planejaBot } from '../src/engine/bot.js';
import { simula } from '../src/engine/physics.js';
import { criaRng } from '../src/engine/rng.js';

const doisXdois = [
  { nome: 'A1', time: 0, ctrl: 'bot', nivel: 3 }, { nome: 'A2', time: 0, ctrl: 'bot', nivel: 3 },
  { nome: 'B1', time: 1, ctrl: 'bot', nivel: 3 }, { nome: 'B2', time: 1, ctrl: 'bot', nivel: 3 },
];

test('2v2: a vez alterna A1, B1, A2, B2 quando ninguém continua', () => {
  const m = P.criaPartida({ regra: '9ball', assentos: doisXdois, seed: 9 });
  m.time = 0;
  const ordem = [];
  for (let i = 0; i < 5; i++) { ordem.push(P.assentoDaVez(m)); P.estourouTempo(m); }
  assert.deepEqual(ordem, [0, 2, 1, 3, 0]);
});

test('validação recusa tacadas impossíveis', () => {
  const m = P.criaPartida({ regra: '8ball', assentos: doisXdois.slice(1, 3), seed: 2 });
  assert.match(P.validaTacada(m, { ang: 0, forca: 1.5 }), /força/);
  assert.match(P.validaTacada(m, { ang: 0, forca: 0.5, efeitoX: 1, efeitoY: 1 }), /efeito/);
  assert.match(P.validaTacada(m, { ang: 0, forca: 0.5, branca: { x: 800, y: 250 } }), /atrás da linha/);
  assert.match(P.validaTacada(m, { ang: NaN, forca: 0.5 }), /malformada/);
  assert.equal(P.validaTacada(m, { ang: 0, forca: 0.5, branca: { x: 200, y: 250 } }), null);
});

test('sinuca: visada fora das opções é recusada', () => {
  const m = P.criaPartida({ regra: 'sinuca', assentos: doisXdois.slice(1, 3), seed: 2 });
  assert.match(P.validaTacada(m, { ang: 0, forca: 0.3, visada: 7 }), /visada/); // na saída só a 1
});

test('replay: refazer pelo histórico dá exatamente a mesma partida', () => {
  for (const regra of ['8ball', '9ball', 'sinuca']) {
    const cfg = { regra, assentos: doisXdois, seed: 42 };
    const m = P.criaPartida(cfg), rng = criaRng(5);
    for (let i = 0; i < 12 && m.fase !== 'fim'; i++) {
      P.iniciaTacada(m, planejaBot(m, 3, rng)); simula(m.mundo); P.concluiTacada(m);
    }
    const r = P.refazPartida(cfg, m.hist);
    assert.equal(JSON.stringify(r.mundo.bolas), JSON.stringify(m.mundo.bolas), regra);
    assert.equal(JSON.stringify(r.rs), JSON.stringify(m.rs), regra);
  }
});

test('replay detecta histórico adulterado', () => {
  const cfg = { regra: '9ball', assentos: doisXdois, seed: 42 };
  const m = P.criaPartida(cfg);
  assert.throws(() => P.refazPartida(cfg, [{ tipo: 'tacada', t: { ang: 0, forca: 3 } }]), /força/);
  void m;
});
