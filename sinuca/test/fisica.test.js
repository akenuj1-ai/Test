import { test } from 'node:test';
import assert from 'node:assert/strict';
import { novaBola, criaMundo, tacar, simula, lancaRaio } from '../src/engine/physics.js';
import { TACOS, W, H } from '../src/engine/config.js';

const P = TACOS.padrao;
/** branca em (300,250), bola 1 em (500,250), tacada reta para a direita */
function frontal(efeitoY, forca = 0.35) {
  const m = criaMundo([novaBola(0, 300, 250), novaBola(1, 500, 250)]);
  tacar(m, { ang: 0, forca, efeitoY }, P);
  simula(m);
  return m;
}

test('bola parada: com um pouco de efeito baixo a branca para perto do ponto de contato', () => {
  const m = frontal(-0.3);
  const c = m.bolas[0];
  assert.ok(Math.abs(c.x - 476) < 60, `branca terminou em ${c.x.toFixed(1)}`);
});

test('siga: efeito alto faz a branca continuar depois do choque', () => {
  const m = frontal(0.8);
  assert.ok(m.bolas[0].x > 560, `branca em ${m.bolas[0].x.toFixed(1)}`);
});

test('puxe: efeito baixo faz a branca voltar', () => {
  const m = frontal(-0.9, 0.5);
  assert.ok(m.bolas[0].x < 400, `branca em ${m.bolas[0].x.toFixed(1)}`);
});

test('efeito lateral à direita abre o ângulo na tabela (efeito "a favor")', () => {
  const ang = -Math.PI / 4; // para cima e para a direita, bate na tabela de cima
  const roda = (ex) => { const m = criaMundo([novaBola(0, 300, 300)]); tacar(m, { ang, forca: 0.3, efeitoX: ex }, P); simula(m); return m.bolas[0].x; };
  const sem = roda(0), direita = roda(0.9), esquerda = roda(-0.9);
  assert.ok(direita > sem + 15, `direita ${direita.toFixed(0)} vs sem ${sem.toFixed(0)}`);
  assert.ok(esquerda < sem - 15, `esquerda ${esquerda.toFixed(0)} vs sem ${sem.toFixed(0)}`);
});

test('a mesma tacada dá sempre o mesmo resultado (determinismo)', () => {
  const roda = () => { const m = criaMundo([novaBola(0, 200, 240), novaBola(1, 600, 260), novaBola(2, 640, 200)]); tacar(m, { ang: 0.03, forca: 0.9, efeitoX: 0.3, efeitoY: -0.4 }, P); simula(m); return JSON.stringify(m.bolas); };
  assert.equal(roda(), roda());
});

test('nenhuma bola atravessa a tabela em tacada forte', () => {
  for (let i = 0; i < 40; i++) {
    const m = criaMundo([novaBola(0, 500, 250), novaBola(1, 520, 300), novaBola(2, 300, 100)]);
    tacar(m, { ang: i * 0.157, forca: 1, efeitoX: (i % 3) - 1, efeitoY: 0 }, P);
    simula(m);
    for (const b of m.bolas) if (!b.fora) assert.ok(b.x >= 0 && b.x <= W && b.y >= 0 && b.y <= H, `bola ${b.n} em ${b.x},${b.y}`);
  }
});

test('raio da linha-guia acha a primeira bola', () => {
  const bolas = [novaBola(0, 100, 250), novaBola(3, 400, 250), novaBola(4, 300, 250)];
  assert.equal(lancaRaio(bolas, 100, 250, 0, 0).bola?.n, 4);
});
