/**
 * Backend SIMULADO. Mesma interface (assíncrona) que o servidor real vai ter,
 * para trocar por chamadas HTTP/WebSocket sem mexer na interface.
 *
 * Tudo o que um servidor de verdade faria está aqui, com os dados guardados no
 * navegador — e é por isso que, nesta versão, um jogador pode editar o
 * próprio saldo. Ver docs/ANTICHEAT.md para o que muda no back-end real.
 *
 * Regras de negócio já valendo:
 *   - valores em centavos inteiros; aposta só das mesas da tabela (APOSTAS)
 *   - mesa paga força o taco padrão
 *   - o resultado não vem do celular: o servidor REFAZ a partida a partir do
 *     histórico de tacadas e da semente que ele mesmo sorteou
 *   - Luck Shot: multiplicadores e posição vêm da semente do servidor e a
 *     tacada é resolvida no servidor
 */

import { APOSTAS, LUCK, TACOS, BOT } from '../engine/config.js';
import { premioPorVencedor, apostaValida, premioLuck } from '../engine/economia.js';
import { refazPartida, REGRAS } from '../engine/match.js';
import { criaLuck, resolveLuck } from '../engine/luck.js';
import { sementeNova } from '../engine/rng.js';

const CHAVE = 'tacoDeOuro.v2';
export const DEPOSITO_MIN = 1000;
export const DEPOSITO_MAX = 500000;
export const FORMATOS = {
  '1v1': { nome: 'Mesa normal', jogadores: 2 },
  '2v2': { nome: 'Mesa 2v2', jogadores: 4 },
  bot: { nome: 'Contra bot', jogadores: 2 },
};

/** Armazenamento: localStorage no navegador, memória no Node (testes). */
export function armazemNavegador() {
  /** @type {Record<string,string>} */ const mem = {};
  return {
    ler(/** @type {string} */ k) { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } },
    gravar(/** @type {string} */ k, /** @type {string} */ v) { try { localStorage.setItem(k, v); } catch { mem[k] = v; } },
  };
}
export function armazemMemoria() {
  /** @type {Record<string,string>} */ const mem = {};
  return { ler: (/** @type {string} */ k) => mem[k] ?? null, gravar: (/** @type {string} */ k, /** @type {string} */ v) => { mem[k] = v; } };
}

const NOMES = ['Rafa', 'Dudu', 'Bia', 'Léo', 'Nanda', 'Tiago', 'Júlia', 'Caio', 'Mel', 'Guto', 'Lara', 'Pedro'];

/**
 * @param {{ ler:(k:string)=>string|null, gravar:(k:string,v:string)=>void }} armazem
 * @param {{ atraso?:number }} [opc]
 */
export function criaApi(armazem, opc = {}) {
  const atraso = opc.atraso ?? 250;
  const espera = () => new Promise((r) => setTimeout(r, atraso * (0.6 + Math.random() * 0.8)));

  /** @type {{ saldo:number, nome:string, extrato:any[], depositos:Record<string,any>, partidas:Record<string,any>, luck:Record<string,any>, stats:{v:number,d:number,luckPago:number,luckGanho:number,luckN:number} }} */
  let db;
  try { db = JSON.parse(armazem.ler(CHAVE) ?? ''); } catch { /* novo */ }
  // @ts-ignore
  if (!db || typeof db.saldo !== 'number') db = { saldo: 0, nome: 'Você', extrato: [], depositos: {}, partidas: {}, luck: {}, stats: { v: 0, d: 0, luckPago: 0, luckGanho: 0, luckN: 0 } };
  const salva = () => armazem.gravar(CHAVE, JSON.stringify(db));
  let seq = Date.now();
  const id = (/** @type {string} */ p) => `${p}_${(seq++).toString(36)}`;

  /** @param {string} tipo @param {number} valor centavos (com sinal) @param {string} desc */
  function lanca(tipo, valor, desc) {
    if (!Number.isInteger(valor)) throw new Error('valor não inteiro');
    if (db.saldo + valor < 0) throw new Error('Saldo insuficiente');
    db.saldo += valor;
    db.extrato.unshift({ id: id('lan'), quando: Date.now(), tipo, valor, saldo: db.saldo, desc });
    if (db.extrato.length > 300) db.extrato.length = 300;
  }
  const perfilPublico = () => ({ nome: db.nome, saldo: db.saldo, stats: { ...db.stats } });

  return {
    async perfil() { await espera(); return perfilPublico(); },

    async extrato() { await espera(); return db.extrato.slice(0, 100); },

    /** Cria uma cobrança Pix (simulada). @param {{valor:number}} p */
    async criarDeposito({ valor }) {
      await espera();
      if (!Number.isInteger(valor) || valor < DEPOSITO_MIN || valor > DEPOSITO_MAX) throw new Error(`Depósito entre ${DEPOSITO_MIN / 100} e ${DEPOSITO_MAX / 100} reais`);
      const dep = { id: id('dep'), valor, status: 'pendente', criado: Date.now(), copiaECola: `00020126TESTE${valor}5204000053039865802BR5913TACO DE OURO6009SAO PAULO62070503***6304TEST` };
      db.depositos[dep.id] = dep; salva();
      return dep;
    },

    /** No servidor real isto é o webhook do banco confirmando o Pix. @param {string} depId */
    async confirmarDepositoTeste(depId) {
      await espera();
      const dep = db.depositos[depId];
      if (!dep) throw new Error('Depósito não encontrado');
      if (dep.status !== 'pendente') throw new Error('Depósito já processado');
      dep.status = 'pago';
      lanca('deposito', dep.valor, 'Depósito Pix (teste)');
      salva();
      return perfilPublico();
    },

    /** Mesas disponíveis. */
    catalogo() {
      return {
        apostas: APOSTAS,
        premio: (/** @type {number} */ a) => premioPorVencedor(a),
        luck: LUCK.ENTRADAS,
        niveis: BOT.slice(1).map((b, i) => ({ nivel: i + 1, nome: /** @type {any} */ (b).nome })),
      };
    },

    /**
     * Entra numa mesa: debita a aposta e devolve a configuração da partida.
     * @param {{ regra:'8ball'|'9ball'|'sinuca', formato:'1v1'|'2v2'|'bot', aposta:number, nivel?:number, taco?:keyof typeof TACOS }} p
     */
    async entrarNaMesa(p) {
      await espera();
      if (!REGRAS[p.regra]) throw new Error('Modo de jogo inválido');
      if (!FORMATOS[p.formato]) throw new Error('Formato inválido');
      if (!apostaValida(p.aposta)) throw new Error('Mesa inválida');
      if (p.formato === 'bot' && p.aposta !== 0) throw new Error('Contra bot é só mesa grátis');
      const taco = p.aposta > 0 ? 'padrao' : (p.taco && TACOS[p.taco] ? p.taco : 'padrao');
      const nomes = [...NOMES].sort(() => Math.random() - 0.5);
      const nivelRival = p.formato === 'bot' ? Math.max(1, Math.min(5, p.nivel ?? 2)) : p.aposta >= 25000 ? 4 : p.aposta >= 2500 ? 3 : 2;
      /** @type {import('../engine/match.js').Assento[]} */
      const assentos = p.formato === '2v2'
        ? [
          { nome: db.nome, time: 0, ctrl: 'local' },
          { nome: `${nomes[0]} (bot de teste)`, time: 0, ctrl: 'bot', nivel: 3 },
          { nome: `${nomes[1]} (bot de teste)`, time: 1, ctrl: 'bot', nivel: nivelRival },
          { nome: `${nomes[2]} (bot de teste)`, time: 1, ctrl: 'bot', nivel: nivelRival },
        ]
        : [
          { nome: db.nome, time: 0, ctrl: 'local' },
          { nome: p.formato === 'bot' ? `Bot ${/** @type {any} */ (BOT[nivelRival]).nome}` : `${nomes[0]} (bot de teste)`, time: 1, ctrl: 'bot', nivel: nivelRival },
        ];
      const config = { regra: p.regra, assentos, seed: sementeNova(), taco };
      if (p.aposta > 0) lanca('aposta', -p.aposta, `Entrada ${FORMATOS[p.formato].nome} · ${REGRAS[p.regra].nome}`);
      const pid = id('par');
      db.partidas[pid] = { id: pid, config, aposta: p.aposta, formato: p.formato, status: 'aberta', criada: Date.now() };
      salva();
      return { partidaId: pid, config: JSON.parse(JSON.stringify(config)), aposta: p.aposta, premio: p.aposta ? premioPorVencedor(p.aposta) : 0 };
    },

    /**
     * Encerra a partida. O servidor refaz tudo a partir do histórico; o que o
     * celular "acha" que aconteceu não conta.
     * @param {string} pid @param {import('../engine/match.js').Entrada[]} hist
     */
    async finalizarPartida(pid, hist) {
      await espera();
      const p = db.partidas[pid];
      if (!p) throw new Error('Partida não encontrada');
      if (p.status !== 'aberta') throw new Error('Partida já encerrada');
      const m = refazPartida(p.config, hist);
      if (m.fase !== 'fim' || m.vencedor === null) throw new Error('Histórico não termina a partida');
      p.status = 'encerrada'; p.vencedor = m.vencedor; p.tacadas = hist.length;
      const ganhou = m.vencedor === 0;
      let premio = 0;
      if (ganhou && p.aposta > 0) { premio = premioPorVencedor(p.aposta); lanca('premio', premio, `Prêmio ${FORMATOS[/** @type {'1v1'} */ (p.formato)].nome} · ${REGRAS[/** @type {'8ball'} */ (p.config.regra)].nome}`); }
      if (ganhou) db.stats.v++; else db.stats.d++;
      salva();
      return { vencedor: m.vencedor, motivo: m.motivo, premio, saldo: db.saldo, verificado: true, placar: m.regra === 'sinuca' ? [...m.rs.pontos] : null };
    },

    /** @param {string} pid @param {import('../engine/match.js').Entrada[]} hist */
    async abandonarPartida(pid, hist) {
      return this.finalizarPartida(pid, [...hist, { tipo: 'abandono', time: 0 }]);
    },

    /** Partidas que ficaram abertas (o app fechou no meio): contam como abandono. */
    async encerrarAbertas() {
      for (const p of Object.values(db.partidas)) if (p.status === 'aberta') { p.status = 'abandonada'; db.stats.d++; }
      salva();
    },

    /** @param {number} entrada */
    async luckEntrar(entrada) {
      await espera();
      if (!LUCK.ENTRADAS.includes(entrada)) throw new Error('Entrada inválida');
      lanca('luck', -entrada, 'Entrada Luck Shot');
      const seed = sementeNova();
      const lid = id('luck');
      db.luck[lid] = { id: lid, seed, entrada, status: 'aberto' };
      db.stats.luckN++; db.stats.luckPago += entrada;
      salva();
      return { luckId: lid, seed, entrada };
    },

    /** @param {string} lid @param {{ang:number, forca:number, efeitoX?:number, efeitoY?:number}} tacada */
    async luckTacar(lid, tacada) {
      await espera();
      const l = db.luck[lid];
      if (!l) throw new Error('Luck Shot não encontrado');
      if (l.status !== 'aberto') throw new Error('Tacada já usada');
      const r = resolveLuck(criaLuck(l.seed), tacada);
      l.status = 'jogado';
      const premio = r.mult ? premioLuck(l.entrada, r.mult) : 0;
      if (premio) { lanca('luck-premio', premio, `Luck Shot x${String(r.mult).replace('.', ',')}`); db.stats.luckGanho += premio; }
      salva();
      return { ...r, premio, saldo: db.saldo };
    },

    /** Só para testes manuais: zera a conta. */
    async zerarConta() {
      db = { saldo: 0, nome: 'Você', extrato: [], depositos: {}, partidas: {}, luck: {}, stats: { v: 0, d: 0, luckPago: 0, luckGanho: 0, luckN: 0 } };
      salva();
      return perfilPublico();
    },
  };
}
