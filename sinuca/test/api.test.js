import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criaApi, armazemMemoria } from '../src/services/api.js';
import { criaPartida, iniciaTacada, concluiTacada } from '../src/engine/match.js';
import { planejaBot } from '../src/engine/bot.js';
import { simula } from '../src/engine/physics.js';
import { criaRng } from '../src/engine/rng.js';

const nova = async (saldo = 10000) => {
  const api = criaApi(armazemMemoria(), { atraso: 0 });
  if (saldo) { const d = await api.criarDeposito({ valor: saldo }); await api.confirmarDepositoTeste(d.id); }
  return api;
};

test('depósito: limites, e não pode confirmar duas vezes', async () => {
  const api = await nova(0);
  await assert.rejects(api.criarDeposito({ valor: 500 }), /Depósito entre/);
  await assert.rejects(api.criarDeposito({ valor: 10.5 }), /Depósito entre/);
  const d = await api.criarDeposito({ valor: 2000 });
  assert.equal((await api.confirmarDepositoTeste(d.id)).saldo, 2000);
  await assert.rejects(api.confirmarDepositoTeste(d.id), /já processado/);
});

test('mesa: só valores da tabela, contra bot só grátis, saldo não fica negativo', async () => {
  const api = await nova(1000);
  await assert.rejects(api.entrarNaMesa({ regra: '8ball', formato: '1v1', aposta: 700 }), /Mesa inválida/);
  await assert.rejects(api.entrarNaMesa({ regra: '8ball', formato: 'bot', aposta: 500 }), /grátis/);
  await assert.rejects(api.entrarNaMesa({ regra: '8ball', formato: '1v1', aposta: 2500 }), /Saldo insuficiente/);
  const r = await api.entrarNaMesa({ regra: '8ball', formato: '1v1', aposta: 500, taco: 'carbono' });
  assert.equal(r.config.taco, 'padrao', 'mesa paga força o taco padrão');
  assert.equal((await api.perfil()).saldo, 500);
});

test('resultado é recalculado pelo servidor; histórico incompleto é recusado', async () => {
  const api = await nova(10000);
  const r = await api.entrarNaMesa({ regra: '9ball', formato: '1v1', aposta: 1000 });
  await assert.rejects(api.finalizarPartida(r.partidaId, []), /não termina/);
  // joga a partida inteira com o planejador do bot nos dois lados
  const m = criaPartida(r.config), rng = criaRng(3);
  while (m.fase !== 'fim') { iniciaTacada(m, planejaBot(m, 4, rng)); simula(m.mundo); concluiTacada(m); }
  const fim = await api.finalizarPartida(r.partidaId, m.hist);
  assert.equal(fim.vencedor, m.vencedor);
  assert.equal(fim.saldo, 9000 + (m.vencedor === 0 ? 1900 : 0));
  await assert.rejects(api.finalizarPartida(r.partidaId, m.hist), /já encerrada/);
});

test('abandono conta como derrota e não devolve a entrada', async () => {
  const api = await nova(5000);
  const r = await api.entrarNaMesa({ regra: 'sinuca', formato: '2v2', aposta: 1000 });
  const fim = await api.abandonarPartida(r.partidaId, []);
  assert.equal(fim.vencedor, 1); assert.equal(fim.saldo, 4000);
});

test('Luck Shot: entrada debitada, tacada resolvida no servidor, uma vez só', async () => {
  const api = await nova(5000);
  const l = await api.luckEntrar(1000);
  assert.equal((await api.perfil()).saldo, 4000);
  const r = await api.luckTacar(l.luckId, { ang: 0, forca: 0.5 });
  assert.ok(r.premio === 0 || r.premio >= 1500);
  await assert.rejects(api.luckTacar(l.luckId, { ang: 0, forca: 0.5 }), /já usada/);
  await assert.rejects(api.luckEntrar(777), /inválida/);
});
